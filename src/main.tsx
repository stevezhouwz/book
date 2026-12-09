import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// 阻止移动端双指缩放与长按菜单带来的“网页感”
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest('input, textarea')) e.preventDefault();
});

// 仅在非 Tauri 网页环境注册 PWA 离线缓存 Service Worker
if ('serviceWorker' in navigator && !('__TAURI_INTERNALS__' in window) && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(<App />);
