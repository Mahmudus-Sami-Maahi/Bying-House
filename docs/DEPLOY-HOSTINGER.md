# Deploying MetaMax Fashions on a Hostinger VPS

This guide takes you from an empty Hostinger VPS to the live website, step by step.
You type the commands; the scripts in [`infra/production/scripts/`](../infra/production/scripts/) do the work.

What ends up running on the server:

| Address | What |
|---|---|
| `https://www.yourdomain.com` | Website |
| `https://www.yourdomain.com/admin` | Admin panel |
| `https://yourdomain.com` | Redirects to `www` |
| `https://api.yourdomain.com` | API (the website uses it internally) |

Four Docker containers: **db** (PostgreSQL 18), **api** (NestJS), **web** (Next.js) and **nginx** (HTTPS, the only one reachable from the internet).
The settings are in [`infra/production/compose.yml`](../infra/production/compose.yml).

Time needed: about 1 hour, plus waiting for DNS.

---

## 1. Create the VPS in Hostinger

1. In **hPanel → VPS**, choose your KVM plan (KVM 2 or bigger; the build needs memory).
2. Operating system: **Ubuntu 24.04 with Docker** (under *OS with Application*). Plain **Ubuntu 24.04** also works; you then install Docker in step 4.
3. Set a strong **root password**, and add your **SSH key** if you have one.
4. When the VPS is ready, note its **IP address** (VPS → Overview).

## 2. Point your domain to the VPS

In the DNS settings of your domain (Hostinger: **hPanel → Domains → your domain → DNS / Nameservers**), make these three records. Delete any old `A` or `CNAME` records with the same names first (for example Hostinger's parking page).

| Type | Name | Points to | TTL |
|---|---|---|---|
| A | `@` | your VPS IP | 300 |
| A | `www` | your VPS IP | 300 |
| A | `api` | your VPS IP | 300 |

DNS changes can take from a few minutes to a few hours. Check from your PC (PowerShell):

```powershell
nslookup www.yourdomain.com
```

Go on when all three names (`yourdomain.com`, `www.yourdomain.com`, `api.yourdomain.com`) return your VPS IP.

## 3. Connect to the server

From PowerShell on your PC (use your VPS IP):

```powershell
ssh root@YOUR_VPS_IP
```

Answer `yes` the first time, then enter the root password. Every command from here on runs **on the server**.

## 4. Prepare the server

```bash
apt update && apt upgrade -y
apt install -y git openssl
docker --version && docker compose version
```

If `docker` is not found (you chose plain Ubuntu), install it with Docker's official script, then check again:

```bash
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version
```

Firewall: allow only SSH, HTTP and HTTPS.

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
```

If you turned on Hostinger's own firewall (hPanel → VPS → Security → Firewall), allow ports 22, 80 and 443 there too.

## 5. Download the code

```bash
git clone https://github.com/Mahmudus-Sami-Maahi/Bying-House.git /opt/metamax
cd /opt/metamax/infra/production
```

## 6. Create the settings file

```bash
./scripts/init-env.sh
nano .env
```

`init-env.sh` creates `.env` and fills all passwords and secrets with random values. In `nano`, set:

- `DOMAIN=yourdomain.com` (no `www`, no `https://`)
- `LETSENCRYPT_EMAIL=you@yourdomain.com`
- E-mail (can wait until later, see step 11): leave `MAIL_TRANSPORT=disabled` for now.

Save with **Ctrl+O, Enter**, quit with **Ctrl+X**.

Keep `.env` private: it holds the database password. Make a copy somewhere safe (a password manager). If it is lost, the secrets can be regenerated, but `POSTGRES_PASSWORD` must stay the same as the first one, or the API can no longer open the database.

## 7. Get the HTTPS certificate

DNS from step 2 must already point to this server.

```bash
./scripts/get-certificate.sh
```

It asks Let's Encrypt for one free certificate covering `yourdomain.com`, `www.yourdomain.com` and `api.yourdomain.com` (running it means you accept the Let's Encrypt Subscriber Agreement).
If it fails with a DNS or "connection" error, wait for DNS and run it again.

## 8. Build and start the site

```bash
./scripts/deploy.sh
```

The first build takes 5–10 minutes. The script builds both apps, creates the database tables, starts everything and waits until all containers are healthy. At the end it lists the containers; all four should say `healthy`.

## 9. Load the content and create your admin account

Once only, with your own e-mail and name:

```bash
./scripts/first-setup.sh you@yourdomain.com "Your Name"
```

It loads the website content, then asks for your admin password twice (it is not shown while typing; use at least 12 characters).
If it stops, for example because the password is too common, just run the same command again: content that is already loaded is skipped.

## 10. Check the site

1. Open `https://www.yourdomain.com`: the website with all its content.
2. Open `https://yourdomain.com`: it should jump to `www`.
3. Open `https://www.yourdomain.com/admin` and sign in with the account from step 9.
4. In the admin panel, open **Site settings** and check the company details, e-mail and phone numbers.
5. Upload a test image in the **Media library** and check it shows.

## 11. Turn on e-mail (contact form notifications)

1. In hPanel, create a mailbox for the site, for example `no-reply@yourdomain.com` (**Emails → Email accounts**).
2. On the server:

   ```bash
   cd /opt/metamax/infra/production
   nano .env
   ```

   ```
   MAIL_TRANSPORT=smtp
   SMTP_HOST=smtp.hostinger.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=no-reply@yourdomain.com
   SMTP_PASS=the mailbox password
   MAIL_FROM=MetaMax Fashions <no-reply@yourdomain.com>
   INQUIRY_NOTIFY_TO=sales@yourdomain.com
   ```

3. Apply it (restarts only the API, a few seconds):

   ```bash
   docker compose up -d api
   ```

4. Send a test inquiry from the website's contact page. You should get the notification, and the visitor address the confirmation. Inquiries sent while e-mail was off are kept and sent now.
5. If the e-mails land in spam: in hPanel → Emails, make sure SPF and DKIM are set up for the domain.

## 12. Daily jobs (backups, clean-up, certificate renewal)

```bash
crontab -e
```

Choose `nano` if asked, and add these three lines at the end:

```cron
30 2 * * * cd /opt/metamax/infra/production && ./scripts/backup.sh >> /var/log/metamax-backup.log 2>&1
0 3 * * * cd /opt/metamax/infra/production && docker compose exec -T api node dist/scripts/maintenance.js >> /var/log/metamax-maintenance.log 2>&1
30 3 * * * cd /opt/metamax/infra/production && ./scripts/renew-certificate.sh >> /var/log/metamax-certificate.log 2>&1
```

- **Backups** (02:30) go to `/opt/metamax/infra/production/backups/` and are kept 14 days. They are on the same server, so once a week download a copy to your PC (from PowerShell on your PC):

  ```powershell
  scp -r root@YOUR_VPS_IP:/opt/metamax/infra/production/backups .\metamax-backups
  ```

  Also consider Hostinger's weekly VPS backups or snapshots (hPanel → VPS → Backups).
- **Maintenance** (03:00) removes ended sign-ins, old sent e-mails, audit entries older than two years and images deleted more than 7 days ago.
- **Certificate renewal** (03:30) renews HTTPS shortly before it expires (every ~60 days).

---

## Updating the site later

After new code is on GitHub `main`:

```bash
cd /opt/metamax
git pull
./infra/production/scripts/deploy.sh
```

Only the containers are replaced; the database and uploaded images stay. Visitors see a short "updating" page for a few seconds. Database changes (migrations) are applied automatically, before the new version starts.

## Useful commands

Run them in `/opt/metamax/infra/production`.

| What | Command |
|---|---|
| Status of the containers | `docker compose ps` |
| Logs (last 100 lines, then follow) | `docker compose logs -f --tail 100 api` (or `web`, `nginx`, `db`) |
| Restart one container | `docker compose restart web` |
| Make a backup now | `./scripts/backup.sh` |
| Add another admin | In the admin panel: **Admin users** (as Owner) |
| Copy the remaining stock images onto the server (optional) | `docker compose exec -T api node dist/scripts/media-copy-external.js` |

**Never run `docker compose down -v`**, `docker volume rm` or `docker volume prune`: they delete the database and all uploaded images. `docker compose down` without `-v` is safe (start again with `./scripts/deploy.sh`).

## Restoring a backup

Choose the files from `backups/` (the date is in the name), then:

```bash
cd /opt/metamax/infra/production
docker compose stop web api
docker compose exec -T db pg_restore -U metamax -d metamax --clean --if-exists < backups/db-YYYYMMDD-HHMMSS.dump
docker compose start api
docker compose exec -T api tar -xzf - -C /data/media < backups/media-YYYYMMDD-HHMMSS.tar.gz
docker compose up -d --force-recreate web
```

## If something goes wrong

| Problem | What to do |
|---|---|
| `get-certificate.sh` fails | DNS does not point to the server yet (`nslookup` from step 2), or port 80 is blocked (step 4 firewall). |
| `deploy.sh` stops with an error | Read the last lines; run `docker compose logs --tail 100 api` (or `web`). Fix, then run `deploy.sh` again; it is safe to repeat. |
| Site shows "We are updating the website" for more than a minute | `docker compose ps`, then the logs of the container that is not `healthy`. |
| API does not start: "must be a real random secret" | A secret in `.env` is a placeholder; run `openssl rand -hex 32` and paste the result. |
| Changed `DOMAIN` | Run `./scripts/get-certificate.sh` for the new names (remove the old certificate first: `docker compose run --rm certbot delete --cert-name metamax`), then `./scripts/deploy.sh`. |
