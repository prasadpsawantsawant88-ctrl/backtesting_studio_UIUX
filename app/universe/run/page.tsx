'use client';
import { useEffect } from 'react';
export default function LegacyRun() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    location.replace(
      '/universe/?run=' + encodeURIComponent(q.get('id') || q.get('run') || ''),
    );
  }, []);
  return null;
}
