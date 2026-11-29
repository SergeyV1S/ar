import type { Ref } from "react";

import { Button } from "@/shared/components";

type MenuPosition = {
  top: number;
  right: number;
};

type ProjectContextMenuProps = {
  menuRef: Ref<HTMLMenuElement>;
  canRename: boolean;
  canManageSecurity: boolean;
  canExport: boolean;
  canImport: boolean;
  canRemove: boolean;
  position: MenuPosition;
  onRename: () => void;
  onSecurity: () => void;
  onExport: () => void;
  onImport: () => void;
  onRemove: () => void;
  close: () => void;
};

export const ProjectContextMenu = ({
  menuRef,
  canRename,
  canManageSecurity,
  canExport,
  canImport,
  canRemove,
  position,
  onRename,
  onSecurity,
  onExport,
  onImport,
  onRemove,
  close
}: ProjectContextMenuProps) => {
  const handleRename = () => {
    onRename();
    close();
  };

  const handleSecurity = () => {
    onSecurity();
    close();
  };

  const handleExport = () => {
    onExport();
    close();
  };

  const handleImport = () => {
    onImport();
    close();
  };

  const handleRemove = () => {
    onRemove();
    close();
  };

  return (
    <menu
      ref={menuRef}
      className='fixed z-50 grid gap-0.5 rounded-xl bg-white shadow-lg border border-[#f0eeef] overflow-hidden p-1'
      role='menu'
      style={{
        top: `${position.top}px`,
        right: `${position.right}px`
      }}
    >
      {canRename && (
        <Button
          icon='pencil'
          className='min-h-10 w-full justify-start text-left bg-transparent'
          onClick={handleRename}
          role='menuitem'
        >
          Переименовать
        </Button>
      )}
      {canManageSecurity && (
        <Button
          icon='shield'
          className='min-h-10 w-full justify-start text-left bg-transparent'
          onClick={handleSecurity}
          role='menuitem'
        >
          Хранение и защита
        </Button>
      )}
      {canExport && (
        <Button
          icon='download'
          className='min-h-10 w-full justify-start text-left bg-transparent'
          onClick={handleExport}
          role='menuitem'
        >
          Скачать JSON
        </Button>
      )}
      {canImport && (
        <Button
          icon='upload'
          className='min-h-10 w-full justify-start text-left bg-transparent'
          onClick={handleImport}
          role='menuitem'
        >
          Импортировать JSON
        </Button>
      )}
      {canRemove && (
        <Button
          icon='trash'
          className='min-h-10 w-full justify-start text-left bg-transparent danger'
          onClick={handleRemove}
          role='menuitem'
        >
          Удалить
        </Button>
      )}
    </menu>
  );
};
