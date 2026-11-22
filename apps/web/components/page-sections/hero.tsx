import { ArrowDown } from "lucide-react";
import { Suspense } from "react";
import { AnimatedHeading } from "@/components/motion/animated-heading";
import { HeroSlideshow } from "@/components/motion/hero-slideshow";
import { Reveal } from "@/components/motion/reveal";
import { PageHero } from "@/components/sections/page-hero";
import { eyebrowLight } from "@/components/ui";
import { getServices } from "@/lib/content/loaders";
import { Actions, imageList, str, strings, type SectionProps } from "./shared";

/** `hero`: the inner-page banner, or the full-screen home slideshow. */
export function HeroSection({ id, data, nextId, pageTitle }: SectionProps & { pageTitle: string }) {
  const slides = items(data);
  if (str(data, "variant") === "home") return <HomeHero id={id} data={data} nextId={nextId} />;
  const first = slides[0];
  return (
    <PageHero
      eyebrow={str(data, "eyebrow")}
      title={str(data, "title")}
      accent={strings(data, "accent")}
      description={str(data, "description")}
      image={first?.url ?? ""}
      imageAlt={first?.alt ?? ""}
      crumbs={[{ label: str(data, "breadcrumb") || pageTitle }]}
      motion={str(data, "motion")}
    >
      {hasExtras(data) ? (
        <>
          <Actions data={data} tone="light" className={str(data, "jumpLinks") === "services" ? "mb-6" : ""} />
          {str(data, "jumpLinks") === "services" && (
            <Suspense fallback={<div className="h-24 max-w-3xl" aria-hidden="true" />}>
              <ServiceJumpLinks />
            </Suspense>
          )}
        </>
      ) : null}
    </PageHero>
  );
}

const items = (data: SectionProps["data"]) => imageList(data, "slides");

function hasExtras(data: SectionProps["data"]) {
  return str(data, "jumpLinks") === "services" || (Array.isArray(data.actions) && data.actions.length > 0);
}

function HomeHero({ data, nextId }: SectionProps) {
  const slides = items(data).map((s) => ({ id: s.url, label: s.alt }));
  return (
    <section className="grain relative isolate flex min-h-[100svh] flex-col overflow-hidden text-white">
      {slides.length > 0 && (
        <HeroSlideshow
          slides={slides}
          interval={(typeof data.slideSeconds === "number" ? data.slideSeconds : 6) * 1000}
          effect={str(data, "slideEffect")}
          autoplay={data.autoplay !== false}
        />
      )}
      <div className="container-page flex flex-1 flex-col justify-center pt-32 pb-28">
        {str(data, "eyebrow") && (
          <Reveal y={12}>
            <p className={eyebrowLight}>{str(data, "eyebrow")}</p>
          </Reveal>
        )}
        <AnimatedHeading
          as="h1"
          immediate
          delay={0.2}
          text={str(data, "title")}
          accent={strings(data, "accent")}
          className="mt-7 max-w-5xl font-display text-[3.25rem] leading-[0.95] font-medium tracking-[-0.025em] sm:text-7xl lg:text-8xl xl:text-[7.25rem]"
        />
        {str(data, "description") && (
          <Reveal delay={0.7} className="mt-8 max-w-xl">
            <p className="text-lg leading-8 text-white/75">{str(data, "description")}</p>
          </Reveal>
        )}
        <Reveal delay={0.85} className="mt-10">
          <Actions data={data} tone="light" />
        </Reveal>
      </div>
      {data.scrollCue === true && nextId && (
        <a
          href={`#${nextId}`}
          className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[0.65rem] font-semibold tracking-[0.3em] text-white/60 uppercase hover:text-white md:flex"
        >
          Scroll
          <ArrowDown className="size-4 animate-bounce" aria-hidden="true" />
        </a>
      )}
    </section>
  );
}

async function ServiceJumpLinks() {
  const services = await getServices();
  return (
    <nav aria-label="Jump to a service" className="flex max-w-3xl flex-wrap gap-2">
      {services.map((s) => (
        <a
          key={s.slug}
          href={`#${s.slug}`}
          className="rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white/80 transition hover:border-gold-bright hover:text-gold-bright"
        >
          {s.title}
        </a>
      ))}
    </nav>
  );
}
