import { assetUrl, getAsset } from '../assets';

interface Props {
  id: string;
  alt?: string;
  class?: string;
  style?: Record<string, string | number>;
}

/** <img> for a manifest asset id. Width/height come from the manifest so layout never jumps. */
export function AssetImg({ id, alt = '', class: cls, style }: Props) {
  const a = getAsset(id);
  return <img src={assetUrl(id)} alt={alt} width={a?.width} height={a?.height} class={cls} style={style} draggable={false} />;
}
