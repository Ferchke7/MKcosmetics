import { CatalogCategory } from '../types/catalog';

export interface BeautyDepartment {
  id: 'skincare' | 'makeup' | 'sets' | 'body_hair' | 'wellness';
  title: string;
  shortTitle: string;
  subtitle: string;
  categories: CatalogCategory[];
  totalCount: number;
  coverPhoto?: string;
}

const DEPT_DEFS: Array<{
  id: BeautyDepartment['id'];
  title: string;
  shortTitle: string;
  subtitle: string;
  match: RegExp;
}> = [
  {
    id: 'skincare',
    title: 'Уход за лицом',
    shortTitle: 'Лицо',
    subtitle: 'Крема, ампулы, маски, SPF и очищение',
    match: /крем|ампул|серум|маск|очищ|солнце|spf|тонер|тоник|мист|эссенц|эмульс|глаз|скраб|пилинг/i,
  },
  {
    id: 'makeup',
    title: 'Макияж',
    shortTitle: 'Макияж',
    subtitle: 'Кушоны, пудры, базы, губы и глаза',
    match: /макияж|пудр|кушон|основ|помад|бальзам|губ/i,
  },
  {
    id: 'sets',
    title: 'Наборы и миниатюры',
    shortTitle: 'Наборы',
    subtitle: 'Люксовые сеты и дорожные версии',
    match: /набор|сет|пробник|миниатюр|саше/i,
  },
  {
    id: 'body_hair',
    title: 'Тело и волосы',
    shortTitle: 'Тело и волосы',
    subtitle: 'Шампуни, уход за телом и мужская линия',
    match: /волос|тел|мужчин|шампун/i,
  },
  {
    id: 'wellness',
    title: 'БАДы и разное',
    shortTitle: 'БАДы',
    subtitle: 'Корейские витамины, коллаген и аксессуары',
    match: /бад|витамин|разн|аксессуар|проч/i,
  },
];

export function groupCategoriesIntoDepartments(categories: CatalogCategory[]): BeautyDepartment[] {
  const buckets = new Map<BeautyDepartment['id'], CatalogCategory[]>();
  for (const d of DEPT_DEFS) {
    buckets.set(d.id, []);
  }

  for (const cat of categories) {
    const title = (cat.title || '').trim();
    if (!title || /^все товары/i.test(title)) continue;

    // Match "Макияж для глаз" to makeup BEFORE "глаз" in skincare!
    if (/макияж/i.test(title)) {
      buckets.get('makeup')!.push(cat);
      continue;
    }

    let matched = false;
    for (const d of DEPT_DEFS) {
      if (d.match.test(title)) {
        buckets.get(d.id)!.push(cat);
        matched = true;
        break;
      }
    }
    if (!matched) {
      buckets.get('wellness')!.push(cat);
    }
  }

  return DEPT_DEFS.map((d) => {
    const cats = (buckets.get(d.id) || []).sort((a, b) => (b.count || 0) - (a.count || 0));
    const totalCount = cats.reduce((sum, c) => sum + (c.count || 0), 0);
    const coverPhoto = cats.find((c) => c.photo)?.photo;
    return {
      id: d.id,
      title: d.title,
      shortTitle: d.shortTitle,
      subtitle: d.subtitle,
      categories: cats,
      totalCount,
      coverPhoto,
    };
  }).filter((d) => d.categories.length > 0);
}
