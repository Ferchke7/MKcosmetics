import React, { useEffect } from 'react';

export interface SEOHeadProps {
  title?: string;
  description?: string;
  keywords?: string;
  canonical?: string;
  image?: string;
  type?: 'website' | 'product' | 'article';
  noindex?: boolean;
  jsonLd?: Record<string, any> | Array<Record<string, any>>;
}

export const SEOHead: React.FC<SEOHeadProps> = ({
  title,
  description,
  keywords,
  canonical,
  image,
  type = 'website',
  noindex = false,
  jsonLd,
}) => {
  useEffect(() => {
    // 1. Title
    if (title) {
      document.title = title;
    }

    const setMeta = (attrName: string, attrVal: string, content: string) => {
      let elem = document.querySelector(`meta[${attrName}="${attrVal}"]`) as HTMLMetaElement | null;
      if (!elem) {
        elem = document.createElement('meta');
        elem.setAttribute(attrName, attrVal);
        document.head.appendChild(elem);
      }
      elem.setAttribute('content', content);
      return elem;
    };

    // 2. Robots meta (cleaned up on unmount so navigating away never leaves stale noindex)
    const prevRobots = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (noindex) {
      setMeta('name', 'robots', 'noindex, nofollow');
    } else if (prevRobots) {
      prevRobots.remove();
    }

    // 3. Standard Meta Tags
    if (description) {
      setMeta('name', 'description', description);
      setMeta('property', 'og:description', description);
      setMeta('name', 'twitter:description', description);
    }

    if (keywords) {
      setMeta('name', 'keywords', keywords);
    }

    if (title) {
      setMeta('property', 'og:title', title);
      setMeta('name', 'twitter:title', title);
    }

    setMeta('property', 'og:type', type);

    // 4. Image (use 1200x630 OG banner as default instead of square logo)
    const defaultImage = 'https://mkkoreacosmetic.com/og-image.jpg';
    const finalImage = image
      ? image.startsWith('/')
        ? `https://mkkoreacosmetic.com${image}`
        : image
      : defaultImage;
    setMeta('property', 'og:image', finalImage);
    setMeta('property', 'og:image:secure_url', finalImage);
    setMeta('name', 'twitter:image', finalImage);
    setMeta('name', 'twitter:card', 'summary_large_image');

    const cleanImgUrl = finalImage.split('?')[0].toLowerCase();
    const mimeEl = document.querySelector('meta[property="og:image:type"]');
    if (cleanImgUrl.endsWith('.jpg') || cleanImgUrl.endsWith('.jpeg')) {
      setMeta('property', 'og:image:type', 'image/jpeg');
    } else if (cleanImgUrl.endsWith('.webp')) {
      setMeta('property', 'og:image:type', 'image/webp');
    } else if (cleanImgUrl.endsWith('.png')) {
      setMeta('property', 'og:image:type', 'image/png');
    } else if (mimeEl) {
      mimeEl.remove();
    }

    // 5. Canonical (omit on noindex pages unless explicitly supplied)
    let linkCanonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (canonical) {
      if (!linkCanonical) {
        linkCanonical = document.createElement('link');
        linkCanonical.setAttribute('rel', 'canonical');
        document.head.appendChild(linkCanonical);
      }
      linkCanonical.setAttribute('href', canonical);
      setMeta('property', 'og:url', canonical);
    } else if (noindex && linkCanonical) {
      linkCanonical.remove();
    }

    // 6. Dynamic JSON-LD Structured Data
    const oldScripts = document.querySelectorAll('script[data-seo="dynamic"]');
    oldScripts.forEach((s) => s.remove());

    if (jsonLd) {
      const items = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
      items.forEach((item) => {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.setAttribute('data-seo', 'dynamic');
        script.textContent = JSON.stringify(item);
        document.head.appendChild(script);
      });
    }

    return () => {
      const scripts = document.querySelectorAll('script[data-seo="dynamic"]');
      scripts.forEach((s) => s.remove());
      if (noindex) {
        const robots = document.querySelector('meta[name="robots"]');
        if (robots) robots.remove();
      }
    };
  }, [title, description, keywords, canonical, image, type, noindex, jsonLd]);

  return null;
};
