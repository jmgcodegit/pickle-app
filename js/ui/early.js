// Runs before anything is drawn, so that a screen kept bright, or very dark, never flashes in the other colours first.
try {
  const colours = localStorage.getItem('pickle-colours');
  if (colours) document.documentElement.dataset.colours = colours;
} catch { /* Night it is. */ }
