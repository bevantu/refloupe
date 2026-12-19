import { site, type Site } from './model.ts'
const media: Record<Site, string[]> = {
  Dribbble: ['dribbble.com'],
  Behance: ['behance.net'],
  Layers: ['layers.to', 'layers-r2.com'],
  Awwwards: ['awwwards.com'],
  Mobbin: ['mobbin.com', 'mobbin.design'],
}
export function allowAsset(website: Site, value: string) {
  try {
    const u = new URL(value)
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      media[website].some((h) => u.hostname === h || u.hostname.endsWith('.' + h))
    )
  } catch {
    return false
  }
}
export const home: Record<Site, string> = {
  Dribbble: 'https://dribbble.com/tags/ui-design',
  Behance: 'https://www.behance.net/galleries/ui-ux',
  Layers: 'https://layers.to/tags/ui',
  Awwwards: 'https://www.awwwards.com/websites/sites_of_the_day/',
  Mobbin: 'https://mobbin.com/',
}
export const siteConfig: Record<Site, { link: string; card: string; author: string; name: string }> = {
  Dribbble: {
    link: 'a[href*="/shots/"]',
    card: '.shot2-item,.shot-thumbnail,li.group,article,.shot-content',
    author:
      'a.hoverable.display-contents,.user-information a,.user-information .display-name,.user-information__name,.shot-user-name,.profile-link.display-name,.shot-header .name',
    name: '.shot-title,.shot2-item-title,.shot-title-link',
  },
  Behance: {
    link: 'a[href*="/gallery/"]',
    card: '[class*="ProjectCover-root"],[class*="ProjectCoverNeue-root"],[class*="ProjectCover-cover"],article',
    author: '[class*="Owner"] a,[class*="owner"] a,[class*="Owners"]',
    name: '[class*="Title-title"],[class*="ProjectCover-title"]',
  },
  Layers: {
    link: 'a[href*="/layers/"]',
    card: 'article,[data-layer-id],[class*="layer-card"]',
    author: 'a[href^="/"]:not([href*="/layers/"])',
    name: '[data-title]',
  },
  Awwwards: {
    link: 'a[href*="/sites/"]',
    card: '.card-site,.js-collectable,article',
    author: '.avatar-name__link,.credits a,.card-site__by a,.card-site__info .link,.by a',
    name: '.card-site__name,.card-site__title',
  },
  Mobbin: {
    link: 'a[href*="/screens/"],a[href*="/apps/"],a[href*="/flows/"],a[href*="/sites/"]',
    card: '[data-testid*="card"],article,figure',
    author: '[data-testid*="app-name"]',
    name: '[data-testid*="screen-name"]',
  },
}
export function assetUrl(website: Site, src: string) {
  if (!allowAsset(website, src)) return ''
  const u = new URL(src)
  // A Next image optimizer can be a remote proxy. Only request Mobbin assets there.
  if (website === 'Mobbin' && u.pathname.includes('/_next/image')) {
    const target = u.searchParams.get('url')
    if (!target || !allowAsset(website, new URL(target, u.origin).href)) return ''
  }
  return u.href
}
export function sameSite(website: Site, path: string) {
  return site(path) === website
}
