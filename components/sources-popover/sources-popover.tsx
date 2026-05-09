/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import {Popover, PopoverButton, PopoverPanel} from '@headlessui/react';
import { Link2 } from 'lucide-react';

interface SourceLink {
  uri: string;
  title: string;
}

interface SourcesPopoverProps {
  sources: SourceLink[];
  buttonText?: string;
  className?: string;
}

export function SourcesPopover({
  sources,
  buttonText = 'Sources',
  className = ''
}: SourcesPopoverProps) {
  if (!sources || sources.length === 0) {
    return null;
  }

  return (
    <Popover className={`relative ${className}`}>
      <PopoverButton className="flex items-center gap-1.5 text-[10px] font-medium text-white/40 hover:text-white transition-colors bg-white/5 hover:bg-white/10 px-2 py-1 rounded-full border border-white/5 focus:outline-none">
        <Link2 className="w-3 h-3" />
        {buttonText} ({sources.length})
      </PopoverButton>
      <PopoverPanel 
        transition 
        className="absolute bottom-full left-0 mb-2 w-64 bg-[#1c1f21] border border-white/10 rounded-xl shadow-2xl p-2 z-[60] transition duration-200 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
      >
        <div className="px-2 py-1.5 text-[10px] uppercase tracking-widest font-bold text-white/20 border-b border-white/5 mb-1">
          Grounded Sources
        </div>
        <div className="max-h-48 overflow-y-auto space-y-1 py-1">
          {sources.map((source) => (
            <a
              key={source.uri}
              href={source.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="block px-2 py-2 text-xs text-white/60 hover:text-white hover:bg-white/5 rounded-lg transition-all truncate"
              title={source.title}
            >
              {source.title}
            </a>
          ))}
        </div>
      </PopoverPanel>
    </Popover>
  );
}
