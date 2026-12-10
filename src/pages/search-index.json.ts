import { getCollection } from 'astro:content';
import slugify from '../utils/slugify';

export async function GET() {
  const posts = await getCollection('blog');
  return new Response(JSON.stringify(posts.map(post => ({
    url: `/posts/${post.data.slug ?? slugify(post.data.title)}/`,
    text: `${post.data.title}\n${post.data.tags.join(' ')}\n${post.body ?? ''}`,
  }))), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
