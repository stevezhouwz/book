import { Logo } from './Logo';

export interface AvatarPreset {
  id: string;
  label: string;
  bg: string;
  emoji?: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'preset:default', label: '流光', bg: 'linear-gradient(135deg, #2563EB, #38BDF8)' },
  { id: 'preset:amber', label: '暖金', bg: 'linear-gradient(135deg, #F59E0B, #D97706)', emoji: '✨' },
  { id: 'preset:emerald', label: '森绿', bg: 'linear-gradient(135deg, #10B981, #059669)', emoji: '🌿' },
  { id: 'preset:violet', label: '星紫', bg: 'linear-gradient(135deg, #8B5CF6, #6366F1)', emoji: '🪐' },
  { id: 'preset:rose', label: '晚霞', bg: 'linear-gradient(135deg, #F43F5E, #FB7185)', emoji: '🌸' },
  { id: 'preset:slate', label: '极夜', bg: 'linear-gradient(135deg, #334155, #0F172A)', emoji: '🌙' },
];

export function Avatar({
  avatar,
  nickname,
  size = 58,
}: {
  avatar?: string;
  nickname?: string;
  size?: number;
}) {
  const val = avatar || 'preset:default';
  if (val.startsWith('data:image/')) {
    return (
      <img
        className="avatar-img"
        src={val}
        alt={nickname || '头像'}
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.34) }}
      />
    );
  }
  if (val === 'preset:default') {
    return <Logo size={size} />;
  }
  const preset = AVATAR_PRESETS.find((p) => p.id === val) ?? AVATAR_PRESETS[1];
  const initial = (nickname || '流').trim().slice(0, 1);
  return (
    <span
      className="avatar-preset"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.34),
        background: preset.bg,
        fontSize: Math.round(size * 0.44),
      }}
      aria-hidden="true"
    >
      {preset.emoji || initial}
    </span>
  );
}

/** 将用户选择的本地图片裁剪并压缩为 160x160 JPEG DataURL，便于本地存储和云同步 */
export async function compressAvatarFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败'));
      el.src = url;
    });
    const side = Math.min(img.width, img.height);
    const sx = Math.max(0, (img.width - side) / 2);
    const sy = Math.max(0, (img.height - side) / 2);
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器不支持图片处理');
    ctx.drawImage(img, sx, sy, side, side, 0, 0, 160, 160);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
