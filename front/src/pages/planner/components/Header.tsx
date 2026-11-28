import { Button } from "@/shared/components/index.ts";
import { Brand } from "./Brand.tsx";

export const Header = ({ openProjects }: { openProjects: () => void }) => {
  return (
    <header className='topbar'>
      <div className='top-inner'>
        <Brand />
        <div className='top-actions'>
          <Button icon='folder' className='planner-project-button' onClick={openProjects}>
            Проекты
          </Button>
        </div>
      </div>
    </header>
  );
};
