import avatars from './avatars.json';

export interface Avatar {
  id: string; // manifest asset id, e.g. avatar_03
  name: string;
  color: string;
  colorName: string;
  look: string;
}

export const AVATARS: Avatar[] = avatars;
export const avatarById = (id: string) => AVATARS.find((a) => a.id === id);
