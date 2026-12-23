import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
	const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://waterloo.app';

	if (process.env.NEXT_PUBLIC_IS_PREVIEW) return { rules: { userAgent: "*", disallow: "/" } };
	return {
		rules: [
			{
				userAgent: '*',
				allow: ['/', '/api/jobs', '/api/v1/jobs', '/api/v1/people'],
				disallow: [
					'/api/',
					'/admin/',
					'/my-jobs/',
					'/inbox/',
					'/bookmarks/',
				],
			},
		],
		sitemap: `${baseUrl}/sitemap.xml`,
	};
}
