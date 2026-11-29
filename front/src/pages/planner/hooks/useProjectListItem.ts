import { useEffect, useRef, useState } from "react";

type MenuPosition = {
  top: number;
  right: number;
};

export const useProjectListItem = () => {
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLMenuElement>(null);
  const isMenuOpen = menuPosition !== null;

  const closeMenu = () => {
    setMenuPosition(null);
  };

  const toggleMenu = () => {
    if (isMenuOpen) {
      closeMenu();
      return;
    }

    const rect = toggleRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPosition({
      top: rect.bottom + 4,
      right: window.innerWidth - rect.right
    });
  };

  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = ({ target }: PointerEvent) => {
      if (!(target instanceof Node)) return;
      if (toggleRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setMenuPosition(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isMenuOpen]);

  return { menuPosition, isMenuOpen, toggleRef, menuRef, toggleMenu, closeMenu };
};
