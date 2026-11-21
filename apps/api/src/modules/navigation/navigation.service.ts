import { HttpStatus, Injectable } from '@nestjs/common';
import { applyOrder, nextPosition } from '../../common/content/ordering.js';
import { AppError, NotFoundError } from '../../common/errors/app-error.js';
import type { Db } from '../../database/db-client.js';
import type { NavItem } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService, TAGS } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import type {
  CreateNavItemBody,
  NavItemView,
  NavMenuView,
  NavOrderBody,
  PublicNavItem,
  UpdateNavItemBody,
} from './navigation.schemas.js';

class InvalidParentError extends AppError {
  constructor(message: string) {
    super('VALIDATION_FAILED', 'The request contains invalid data.', HttpStatus.UNPROCESSABLE_ENTITY, [
      { path: 'parentId', message },
    ]);
  }
}

/** Menus and their items (one level of nesting: a dropdown and its links). */
@Injectable()
export class NavigationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  async listMenus(): Promise<NavMenuView[]> {
    const menus = await this.prisma.navMenu.findMany({
      orderBy: { key: 'asc' },
      include: { items: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } },
    });
    return menus.map((menu) => ({ id: menu.id, key: menu.key, name: menu.name, items: tree(menu.items, toView) }));
  }

  /** Visible items of every menu, keyed by menu key (for `GET /public/site`). */
  async publicMenus(): Promise<Record<string, PublicNavItem[]>> {
    const menus = await this.prisma.navMenu.findMany({
      include: { items: { where: { isVisible: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } },
    });
    return Object.fromEntries(menus.map((menu) => [menu.key, tree(menu.items, toPublic)]));
  }

  async createItem(menuKey: string, body: CreateNavItemBody): Promise<NavItemView> {
    const menu = await this.menuByKey(menuKey);
    const item = await this.prisma.$transaction(async (tx) => {
      if (body.parentId) await this.assertParent(tx, menu.id, body.parentId);
      const position = await nextPosition(tx.navItem as never, { menuId: menu.id, parentId: body.parentId });
      const created = await tx.navItem.create({ data: { ...body, menuId: menu.id, position } });
      await this.audit.record(
        {
          action: 'navigation.item.create',
          entityType: 'nav_item',
          entityId: created.id,
          changes: { menu: menuKey, label: created.label, href: created.href },
        },
        tx,
      );
      return created;
    });
    this.revalidation.notify([TAGS.navigation]);
    return { ...toView(item), children: [] };
  }

  async updateItem(id: string, body: UpdateNavItemBody): Promise<NavItemView> {
    const item = await this.prisma.$transaction(async (tx) => {
      const before = await tx.navItem.findUnique({ where: { id }, include: { children: { select: { id: true } } } });
      if (!before) throw new NotFoundError('Menu item not found.');

      let position: number | undefined;
      if (body.parentId !== undefined && body.parentId !== before.parentId) {
        if (body.parentId === id) throw new InvalidParentError('An item cannot be its own parent.');
        if (body.parentId && before.children.length > 0) {
          throw new InvalidParentError('This item has sub-items; move them first (menus nest one level deep).');
        }
        if (body.parentId) await this.assertParent(tx, before.menuId, body.parentId);
        position = await nextPosition(tx.navItem as never, { menuId: before.menuId, parentId: body.parentId });
      }

      const updated = await tx.navItem.update({
        where: { id },
        data: { ...body, ...(position !== undefined ? { position } : {}) },
      });
      const changes = diffChanges(before as unknown as Record<string, unknown>, body);
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          { action: 'navigation.item.update', entityType: 'nav_item', entityId: id, changes },
          tx,
        );
      }
      return updated;
    });
    this.revalidation.notify([TAGS.navigation]);
    const children = await this.prisma.navItem.findMany({ where: { parentId: id }, orderBy: { position: 'asc' } });
    return { ...toView(item), children: children.map(toView) };
  }

  async deleteItem(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.navItem.findUnique({
        where: { id },
        include: { _count: { select: { children: true } } },
      });
      if (!before) throw new NotFoundError('Menu item not found.');
      await tx.navItem.delete({ where: { id } }); // children cascade
      await this.audit.record(
        {
          action: 'navigation.item.delete',
          entityType: 'nav_item',
          entityId: id,
          changes: { label: before.label, href: before.href, childrenDeleted: before._count.children },
        },
        tx,
      );
    });
    this.revalidation.notify([TAGS.navigation]);
  }

  async reorder(menuKey: string, body: NavOrderBody): Promise<NavMenuView> {
    const menu = await this.menuByKey(menuKey);
    await this.prisma.$transaction(async (tx) => {
      if (body.parentId) await this.assertParent(tx, menu.id, body.parentId);
      await applyOrder(tx.navItem as never, { menuId: menu.id, parentId: body.parentId }, body.ids);
      await this.audit.record(
        {
          action: 'navigation.reorder',
          entityType: 'nav_menu',
          entityId: menu.id,
          changes: { parentId: body.parentId, ids: body.ids },
        },
        tx,
      );
    });
    this.revalidation.notify([TAGS.navigation]);
    const menus = await this.listMenus();
    return menus.find((m) => m.key === menuKey)!;
  }

  private async menuByKey(key: string) {
    const menu = await this.prisma.navMenu.findUnique({ where: { key } });
    if (!menu) throw new NotFoundError(`Menu "${key}" not found.`);
    return menu;
  }

  private async assertParent(db: Db, menuId: string, parentId: string): Promise<void> {
    const parent = await db.navItem.findUnique({ where: { id: parentId }, select: { menuId: true, parentId: true } });
    if (!parent || parent.menuId !== menuId)
      throw new InvalidParentError('The parent must be an item of the same menu.');
    if (parent.parentId)
      throw new InvalidParentError('Menus nest one level deep: the parent must be a top-level item.');
  }
}

function toView(item: NavItem): Omit<NavItemView, 'children'> {
  return {
    id: item.id,
    label: item.label,
    href: item.href,
    description: item.description,
    parentId: item.parentId,
    position: item.position,
    isVisible: item.isVisible,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function toPublic(item: NavItem): Omit<PublicNavItem, 'children'> {
  return { label: item.label, href: item.href, description: item.description };
}

/** Top-level items with their children, both already sorted by position. */
function tree<T>(items: NavItem[], map: (item: NavItem) => T): (T & { children: T[] })[] {
  const byParent = new Map<string, NavItem[]>();
  for (const item of items) {
    if (item.parentId) byParent.set(item.parentId, [...(byParent.get(item.parentId) ?? []), item]);
  }
  return items
    .filter((item) => !item.parentId)
    .map((item) => ({ ...map(item), children: (byParent.get(item.id) ?? []).map(map) }));
}
