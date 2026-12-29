import { siteName } from '../site.js';
import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import slugify from '../utils/slugify';

export async function GET(context) {
  const posts = await getCollection('blog');
  return rss({
    title: siteName,
    description: 'Systems programming and graphics',
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/posts/${post.data.slug ?? slugify(post.data.title)}/`,
    })),
    customData: `<language>ko-KR</language>`,
  });
}
