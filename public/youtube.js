export function extractYouTubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1) || null;
    if (u.hostname.includes('youtube.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const parts = u.pathname.split('/').filter(Boolean);
      const i = parts.findIndex((p) => p === 'shorts' || p === 'embed');
      if (i >= 0 && parts[i+1]) return parts[i+1];
    }
    return null;
  } catch { return null; }
}
