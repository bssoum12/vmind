'use client';

import { useEffect, useState } from 'react';
import { fetchSkillReference, loadedSkillReference, type SkillReference } from '@/shared/api/skills-api';

/** The skill reference lists (categories, types, scopes) from the backend; null until they are loaded. */
export function useSkillReference(): SkillReference | null {
  const [reference, setReference] = useState<SkillReference | null>(loadedSkillReference());

  useEffect(() => {
    let active = true;
    fetchSkillReference().then((value) => {
      if (active && value) setReference(value);
    });
    return () => {
      active = false;
    };
  }, []);

  return reference;
}
