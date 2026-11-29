import type { MouseEventHandler } from "react";

import { Button, Icon } from "@/shared/components";

import { useProjectListItem } from "../hooks/index.ts";
import { ProjectContextMenu } from "./ProjectContextMenu.tsx";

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
  const { menuPosition, isMenuOpen, toggleRef, menuRef, toggleMenu, closeMenu } =
    useProjectListItem();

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
            aria-expanded={isMenuOpen}
            aria-haspopup='menu'
            disabled={busy}
            onClick={toggleMenu}
          >
            <Icon name='more' size={16} />
          </button>
        )}
      </div>
      {isCurrent && hasDetails && menuPosition && (
        <ProjectContextMenu
          menuRef={menuRef}
          canRename
          canManageSecurity
          canExport
          canImport
          canRemove={canRemove}
          position={menuPosition}
          onRename={onRename}
          onSecurity={onSecurity}
          onExport={onExport}
          onImport={onImport}
          onRemove={onRemove}
          close={closeMenu}
        />
      )}
    </li>
  );
};
