import type { CollectionEntry } from 'astro:content';
import slugify from './slugify';
export type Post = CollectionEntry<'blog'>;
export const postUrl = (post: Post) => `/posts/${post.data.slug ?? slugify(post.data.title)}/`;
export function groupSeries(posts: Post[]) {
  const groups = new Map<string, { id: string; title: string; posts: Post[] }>();
  for (const post of posts) {
    const series = post.data.series;
    if (!series) continue;
    const group = groups.get(series.id) ?? { id: series.id, title: series.title, posts: [] };
    if (group.title !== series.title) throw new Error(`Inconsistent title for series: ${series.id}`);
    if (group.posts.some(p => p.data.series!.order === series.order)) throw new Error(`Duplicate order in series: ${series.id}/${series.order}`);
    group.posts.push(post);
    groups.set(series.id, group);
  }
  return [...groups.values()].map(group => ({
    ...group,
    posts: group.posts.sort((a, b) => a.data.series!.order - b.data.series!.order),
    updated: new Date(Math.max(...group.posts.map(p => p.data.pubDate.getTime())))
  })).sort((a, b) => b.updated.getTime() - a.updated.getTime() || a.id.localeCompare(b.id));
}
