import Image from 'next/image';
import openai from '@lobehub/icons-static-svg/icons/openai.svg';
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg';
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg';
import meta from '@lobehub/icons-static-svg/icons/meta-color.svg';
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg';
import type { Model } from '@/lib/playground';

const icons: Record<string, string> = { openai, claude, gemini, meta, deepseek };

export default function ModelIcon({ model, size = 20 }: { model: Model; size?: number }) {
  return (
    <Image
      src={icons[model.icon]}
      width={size}
      height={size}
      alt=""
      unoptimized
      style={{ filter: model.icon === 'openai' ? 'invert(1)' : undefined }}
    />
  );
}
