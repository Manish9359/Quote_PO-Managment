import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopNav } from './TopNav';
import { CommandPalette } from './CommandPalette';
import { ProjectContextModal } from '../project/ProjectContextModal';
import { Code2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export const AppShell: React.FC = () => {
  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem('qin_sidebar_collapsed') === 'true';
  });

  const handleToggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('qin_sidebar_collapsed', String(next));
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col relative overflow-x-hidden selection:bg-primary/20 selection:text-primary">
      {/* Ambient Glassmorphism Luminous Glows */}
      <div className="fixed top-0 left-1/4 w-[750px] h-[750px] rounded-full bg-primary/10 blur-[160px] pointer-events-none -z-10" />
      <div className="fixed bottom-10 right-10 w-[650px] h-[650px] rounded-full bg-secondary/8 blur-[150px] pointer-events-none -z-10" />
      <div className="fixed top-1/2 -left-20 w-[550px] h-[550px] rounded-full bg-accent/6 blur-[140px] pointer-events-none -z-10" />

      {/* Sidebar */}
      <Sidebar
        isOpenMobile={isOpenMobile}
        onCloseMobile={() => setIsOpenMobile(false)}
        isCollapsed={isCollapsed}
        onToggleCollapse={handleToggleCollapse}
      />

      {/* Main Content Area */}
      <div
        className={cn(
          'flex-1 flex flex-col transition-colors duration-200 motion-reduce:transition-none',
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        )}
      >
        <TopNav onOpenMobileSidebar={() => setIsOpenMobile(true)} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1720px] w-full mx-auto animate-in fade-in duration-200">
          <Outlet />
        </main>

        {/* Global Platform Footer */}
        <footer className="py-3 px-6 text-center text-xs text-muted-foreground/60 border-t border-border/30 flex items-center justify-center gap-2">
          <Code2 className="w-3.5 h-3.5 text-primary/60" />
          <span>Designed & Developed by <span className="text-foreground/80 font-medium">Shivaji Sambherao</span></span>
        </footer>
      </div>

      {/* Mandatory Project Context Modal */}
      <ProjectContextModal />

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette />
    </div>
  );
};
