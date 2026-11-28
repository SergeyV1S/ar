import { type MouseEventHandler, useEffect, useRef, useState } from "react";

import { Button, Icon } from "@/shared/components";

import { ProjectContextMenu } from "./ProjectContextMenu.tsx";

type MenuPosition = {
  top: number;
  right: number;
};

type ProjectListItemProps = {
  id: string;
  title: string;
  protected: boolean;
  isCurrent: boolean;
  hasDetails: boolean;
  canRemove: boolean;
  busy: boolean;
  onSelect: MouseEventHandler<HTMLButtonElement>;
  onRename: () => void;
  onSecurity: () => void;
  onExport: () => void;
  onImport: () => void;
  onRemove: () => void;
};

export const ProjectListItem = ({
  id,
  title,
  protected: isProtected,
  isCurrent,
  hasDetails,
  canRemove,
  busy,
  onSelect,
  onRename,
  onSecurity,
  onExport,
  onImport,
  onRemove
}: ProjectListItemProps) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const handleMenuToggle = () => {
    if (!menuOpen && toggleRef.current) {
      const rect = toggleRef.current.getBoundingClientRect();
      setMenuPos({
        top: rect.bottom + 4,
        right: window.innerWidth - rect.right
      });
    }
    setMenuOpen((prev) => !prev);
  };

  const handleMenuClose = () => {
    setMenuOpen(false);
  };

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutside = (e: MouseEvent) => {
      if (toggleRef.current && !toggleRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [menuOpen]);

  return (
    <li className='relative min-w-0'>
      <div
        className={`flex items-center gap-1 rounded-[9px] transition-colors ${isCurrent ? "bg-purple-soft" : ""}`}
      >
        <Button
          icon={isProtected ? "lock" : "folder"}
          className={`min-h-11 flex-1 justify-start text-left whitespace-normal bg-transparent ${isCurrent ? "text-purple-dark" : ""}`}
          aria-current={isCurrent || undefined}
          disabled={busy}
          value={id}
          onClick={onSelect}
        >
          <span className='wrap-anywhere'>{title}</span>
        </Button>
        {isCurrent && hasDetails && (
          <button
            ref={toggleRef}
            type='button'
            className='icon-btn mr-1 flex-none'
            aria-label='Действия с проектом'
            aria-expanded={menuOpen}
            aria-haspopup='menu'
            disabled={busy}
            onClick={handleMenuToggle}
          >
            <Icon name='more' size={16} />
          </button>
        )}
      </div>
      {isCurrent && hasDetails && menuOpen && menuPos && (
        <ProjectContextMenu
          canRename
          canManageSecurity
          canExport
          canImport
          canRemove={canRemove}
          position={menuPos}
          onRename={onRename}
          onSecurity={onSecurity}
          onExport={onExport}
          onImport={onImport}
          onRemove={onRemove}
          close={handleMenuClose}
        />
      )}
    </li>
  );
};
