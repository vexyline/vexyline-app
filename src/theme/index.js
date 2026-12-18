import React, { createContext, useContext } from 'react';
import { useSelector } from 'react-redux';
import terminal from './themes/terminal';
import aurora   from './themes/aurora';
import ember    from './themes/ember';
import arctic   from './themes/arctic';
import ink      from './themes/ink';
import slate    from './themes/slate';
import forest   from './themes/forest';
import sakura   from './themes/sakura';

const themes = {
  terminal,
  aurora,
  ember,
  arctic,
  ink,
  slate,
  forest,
  sakura,
};

const ThemeContext = createContext(terminal);

export function ThemeProvider({ children }) {
  const activeThemeId = useSelector(state => state.ui?.activeTheme) || 'terminal';
  const theme = themes[activeThemeId] || terminal;

  return (
    <ThemeContext.Provider value={theme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export { themes };
