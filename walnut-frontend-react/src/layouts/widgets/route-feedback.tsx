import { useEffect, useRef, useState } from 'react';

import { usePreferences } from '@/core/preferences';
import { Spin } from 'antd';
import { useLocation } from 'react-router';

/**
 * 页面切换反馈（preferences.transition.progress / loading）。
 * 对应 Vue 侧 nprogress 顶部进度条（router/guard.ts）+ 内容区 Loading
 * （use-content-spinner.ts）：
 * - 首次导航（含全局刷新）同样显示进度条与内容遮罩；
 * - 已加载过的路径再次进入不重复显示（Vue loadedPaths 语义）；
 * - 遮罩最小显示 500ms（Vue minShowTime）。
 * 瞬时遮罩/进度条在像素门禁里由 FREEZE_CSS 隐藏，不影响截图比对。
 */
export function RouteFeedback() {
  const { preferences } = usePreferences();
  const location = useLocation();
  const [active, setActive] = useState(false);
  const loadedPaths = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const path = location.pathname;
    // 对应 Vue guard：to.meta.loaded 为 true 时不起进度条/遮罩
    if (loadedPaths.current.has(path)) return;
    loadedPaths.current.add(path);
    const start = performance.now();
    setActive(true);
    // 清理上一个未结束的计时（路由快速连切）；不挂独立 unmount cleanup——
    // StrictMode 双跑 effect 时第二次会因 loadedPaths 早退，独立 cleanup 会误清计时器
    window.clearTimeout(timerRef.current);
    // 路由组件挂载后才跑本 effect，故最小显示时间从此刻补足（Vue 为导航起点计）
    timerRef.current = window.setTimeout(
      () => setActive(false),
      Math.max(0, 500 - (performance.now() - start)),
    );
  }, [location.pathname]);

  const { loading, progress } = preferences.transition;
  if (!active) return null;

  return (
    <>
      {progress ? <div className="walnut-progress-bar" /> : null}
      {loading ? (
        <div className="walnut-content-loading bg-background/60 absolute inset-0 z-50 flex items-center justify-center">
          <Spin />
        </div>
      ) : null}
    </>
  );
}
