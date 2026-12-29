import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemePreset =
  | 'midnight-indigo'
  | 'arctic-light'
  | 'graphite-emerald'
  | 'royal-violet'
  | 'ocean-teal';

export interface ThemeConfig {
  preset: ThemePreset;
  highContrast: boolean;
  reducedMotion: boolean;
  customAccent?: string;
}

interface ThemeContextType {
  theme: ThemePreset;
  highContrast: boolean;
  reducedMotion: boolean;
  customAccent?: string;
  setTheme: (theme: ThemePreset) => void;
  toggleHighContrast: () => void;
  toggleReducedMotion: () => void;
  setCustomAccent: (color?: string) => void;
  themePresets: Array<{ id: ThemePreset; name: string; description: string; colors: string[] }>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const THEME_PRESETS: Array<{
  id: ThemePreset;
  name: string;
  description: string;
  colors: string[];
}> = [
  {
    id: 'midnight-indigo',
    name: 'Midnight Indigo',
    description: 'Dark charcoal & navy with electric indigo actions and cyan highlights',
    colors: ['#090e1a', '#6366f1', '#06b6d4'],
  },
  {
    id: 'arctic-light',
    name: 'Arctic Light',
    description: 'Clean enterprise white & slate with cobalt blue navigation and controls',
    colors: ['#f1f5f9', '#2563eb', '#0ea5e9'],
  },
  {
    id: 'graphite-emerald',
    name: 'Graphite Emerald',
    description: 'Obsidian forest control room with vivid emerald accents',
    colors: ['#06110a', '#10b981', '#34d399'],
  },
  {
    id: 'royal-violet',
    name: 'Royal Violet',
    description: 'Deep imperial violet and royal purple with radiant lavender accents',
    colors: ['#110826', '#a855f7', '#c084fc'],
  },
  {
    id: 'ocean-teal',
    name: 'Ocean Teal',
    description: 'Deep oceanic marine with vivid aqua teal and cyan indicators',
    colors: ['#051421', '#14b8a6', '#06b6d4'],
  },
];

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemePreset>(() => {
    const saved = localStorage.getItem('qin_theme_preset') as ThemePreset;
    return saved && THEME_PRESETS.some(p => p.id === saved) ? saved : 'midnight-indigo';
  });

  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return localStorage.getItem('qin_high_contrast') === 'true';
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    return localStorage.getItem('qin_reduced_motion') === 'true';
  });

  const [customAccent, setCustomAccentState] = useState<string | undefined>(() => {
    return localStorage.getItem('qin_custom_accent') || undefined;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    localStorage.setItem('qin_theme_preset', theme);

    if (highContrast) {
      root.setAttribute('data-contrast', 'high');
    } else {
      root.removeAttribute('data-contrast');
    }
    localStorage.setItem('qin_high_contrast', String(highContrast));

    if (reducedMotion) {
      root.setAttribute('data-motion', 'reduced');
    } else {
      root.removeAttribute('data-motion');
    }
    localStorage.setItem('qin_reduced_motion', String(reducedMotion));

    if (customAccent) {
      root.style.setProperty('--primary', customAccent);
      localStorage.setItem('qin_custom_accent', customAccent);
    } else {
      root.style.removeProperty('--primary');
      localStorage.removeItem('qin_custom_accent');
    }
  }, [theme, highContrast, reducedMotion, customAccent]);

  const setTheme = (newTheme: ThemePreset) => {
    setThemeState(newTheme);
  };

  const toggleHighContrast = () => {
    setHighContrast(prev => !prev);
  };

  const toggleReducedMotion = () => {
    setReducedMotion(prev => !prev);
  };

  const setCustomAccent = (color?: string) => {
    setCustomAccentState(color);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        highContrast,
        reducedMotion,
        customAccent,
        setTheme,
        toggleHighContrast,
        toggleReducedMotion,
        setCustomAccent,
        themePresets: THEME_PRESETS,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
