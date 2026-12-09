/** 平台能力封装：在 Tauri 中走原生插件，在浏览器中优雅降级 */
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function biometricAvailable(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { checkStatus } = await import('@tauri-apps/plugin-biometric');
    const s = await checkStatus();
    return !!s.isAvailable;
  } catch {
    return false;
  }
}

export async function biometricAuth(reason = '验证身份以解锁流光记账'): Promise<boolean> {
  try {
    const { authenticate } = await import('@tauri-apps/plugin-biometric');
    await authenticate(reason, { allowDeviceCredential: false, cancelTitle: '使用手势密码' });
    return true;
  } catch {
    return false;
  }
}

/** 保存文本文件，返回是否成功 */
export async function saveTextFile(filename: string, content: string, ext: string): Promise<boolean> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: filename, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (!path) return false;
    const { writeTextFile } = await import('@tauri-apps/plugin-fs');
    await writeTextFile(path, content);
    return true;
  }
  const blob = new Blob([content], { type: ext === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}

/** 选择并读取一个二进制文件（支持 .xlsx / .csv 等） */
export async function openBinaryFile(accept: string): Promise<{ name: string; buffer: ArrayBuffer } | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ multiple: false, directory: false });
    if (!path || Array.isArray(path)) return null;
    const { readFile } = await import('@tauri-apps/plugin-fs');
    const bytes = await readFile(path);
    return { name: path.split(/[/\\]/).pop() || 'bill', buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      f.arrayBuffer().then(
        (buffer) => resolve({ name: f.name, buffer }),
        () => resolve(null),
      );
    };
    input.click();
  });
}

/** 选择并读取一个文本文件 */
export async function openTextFile(accept: string): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ multiple: false, directory: false });
    if (!path || Array.isArray(path)) return null;
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    return readTextFile(path);
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      f.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}
