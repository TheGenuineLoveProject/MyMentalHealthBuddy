function escapeXml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function publishedBlogSitemapEntries(posts, origin = "https://www.mymentalhealthbuddy.com") {
  return (Array.isArray(posts) ? posts : [])
    .filter((post) => post?.status === "published" && post?.visibility === "public" && post?.slug)
    .filter((post) => !/test-fixture|^fixture-/i.test(String(post.slug)))
    .map((post) => {
      const lastmod = post.updatedAt || post.publishedAt;
      const day = lastmod ? new Date(lastmod).toISOString().slice(0, 10) : "";
      return `  <url>
    <loc>${escapeXml(`${origin}/blog/${post.slug}`)}</loc>${day ? `
    <lastmod>${day}</lastmod>` : ""}
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`;
    });
}

export function appendPublishedBlogUrls(sitemapXml, posts, origin) {
  const xml = String(sitemapXml || "");
  const entries = publishedBlogSitemapEntries(posts, origin).filter((entry) => {
    const loc = entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
    return loc && !xml.includes(`<loc>${loc}</loc>`);
  });
  if (!entries.length) return xml;
  return xml.replace("</urlset>", `${entries.join("\n")}\n</urlset>`);
}
