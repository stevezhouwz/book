import { useEffect, useRef } from 'react';

/**
 * 系统返回键（Android 物理返回 / 手势返回）管理。
 * 每个打开的层（页面、弹窗）压入一条 history 记录；返回时关闭最上层。
 */
const handlers: (() => void)[] = [];
let ignore = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignore > 0) {
      ignore--;
      return;
    }
    const fn = handlers.pop();
    fn?.();
  });
}

function pushBack(fn: () => void) {
  handlers.push(fn);
  history.pushState({ layer: handlers.length }, '');
  return () => {
    const i = handlers.lastIndexOf(fn);
    if (i >= 0) {
      handlers.splice(i, 1);
      ignore++;
      history.back();
    }
  };
}

export function useBack(active: boolean, onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!active) return;
    return pushBack(() => ref.current());
  }, [active]);
}
