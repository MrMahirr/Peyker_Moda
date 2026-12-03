export interface PageTitleNavChild {
  title: string;
  path: string;
}

export interface PageTitleNavItem {
  title: string;
  path: string;
  children?: readonly PageTitleNavChild[];
}

const normalizePath = (path: string): string =>
  path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;

const KNOWN_ROUTE_MATCHERS: readonly { match: (path: string) => boolean; title: string }[] = [
  { match: (path) => path === '/catalog/new', title: 'Yeni Ürün' },
  { match: (path) => /^\/catalog\/[^/]+\/edit$/.test(path), title: 'Ürün Düzenle' },
  { match: (path) => /^\/catalog\/[^/]+$/.test(path), title: 'Ürün Detayı' },
  { match: (path) => path === '/inventory', title: 'Envanter' },
];

export const getPageTitle = (
  pathname: string,
  navItems: readonly PageTitleNavItem[],
): string => {
  const normalizedPathname = normalizePath(pathname || '/');

  // 1. Tam eşleşme (üst ve alt öğeler)
  for (const item of navItems) {
    if (normalizePath(item.path) === normalizedPathname) {
      return item.title;
    }
    if (item.children) {
      for (const child of item.children) {
        if (normalizePath(child.path) === normalizedPathname) {
          return child.title;
        }
      }
    }
  }

  // 2. Bilinen dinamik / navigasyonda yer almayan yollar
  for (const route of KNOWN_ROUTE_MATCHERS) {
    if (route.match(normalizedPathname)) {
      return route.title;
    }
  }

  // 3. En uzun önek eşleşmesi ('/' hariç)
  const candidates: PageTitleNavChild[] = [];
  for (const item of navItems) {
    candidates.push({ path: item.path, title: item.title });
    if (item.children) {
      for (const child of item.children) {
        candidates.push(child);
      }
    }
  }

  let bestMatch: PageTitleNavChild | null = null;
  for (const entry of candidates) {
    const candidatePath = normalizePath(entry.path);
    if (!candidatePath || candidatePath === '/') continue;
    if (normalizedPathname.startsWith(`${candidatePath}/`)) {
      if (!bestMatch || candidatePath.length > bestMatch.path.length) {
        bestMatch = { path: candidatePath, title: entry.title };
      }
    }
  }

  if (bestMatch) {
    return bestMatch.title;
  }

  // 4. Varsayılan
  return normalizedPathname === '/' ? 'Dashboard' : 'Yönetim';
};
