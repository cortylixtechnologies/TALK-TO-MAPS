/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/**
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import cn from 'classnames';
// FIX: Added missing React imports.
import React, { memo, useEffect, useRef, useState, FormEvent, Ref } from 'react';
import { AudioRecorder } from '../lib/audio-recorder';
import { useLogStore, useUI, useSettings } from '@/lib/state';
import { 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Play, 
  Square, 
  Send, 
  Settings, 
  Keyboard,
  ChevronDown
} from 'lucide-react';

import { useLiveAPIContext } from '../contexts/LiveAPIContext';

// Hook to detect screen size for responsive component rendering
const useMediaQuery = (query: string) => {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    if (media.matches !== matches) {
      setMatches(media.matches);
    }
    const listener = () => {
      setMatches(media.matches);
    };
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [matches, query]);

  return matches;
};

export type ControlTrayProps = {
  trayRef?: Ref<HTMLElement>;
};

function ControlTray({trayRef}: ControlTrayProps) {
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [audioRecorder] = useState(() => new AudioRecorder());
  const [muted, setMuted] = useState(true);
  const [textPrompt, setTextPrompt] = useState('');
  const connectButtonRef = useRef<HTMLButtonElement>(null);
  const { toggleSidebar } = useUI();
  const { activateEasterEggMode } = useSettings();
  const settingsClickTimestamps = useRef<number[]>([]);
  const isMobile = useMediaQuery('(max-width: 768px), (orientation: landscape) and (max-height: 768px)');
  const [isTextEntryVisible, setIsTextEntryVisible] = useState(false);
  const isLandscape = useMediaQuery('(orientation: landscape) and (max-height: 768px)');


  const { client, connected, connect, disconnect, audioStreamer } =
    useLiveAPIContext();

  useEffect(() => {
    if (audioStreamer.current) {
      audioStreamer.current.gainNode.gain.value = speakerMuted ? 0 : 1;
    }
  }, [speakerMuted, audioStreamer]);

  useEffect(() => {
    if (!connected && connectButtonRef.current) {
      connectButtonRef.current.focus();
    }
  }, [connected]);

  useEffect(() => {
    const onData = (base64: string) => {
      client.sendRealtimeInput([
        {
          mimeType: 'audio/pcm;rate=16000',
          data: base64,
        },
      ]);
    };
    
    if (connected && !muted && audioRecorder) {
      audioRecorder.on('data', onData);
      audioRecorder.start();
    } else {
      audioRecorder.stop();
    }
    return () => {
      audioRecorder.off('data', onData);
    };
  }, [connected, client, muted, audioRecorder]);

  const handleMicClick = () => {
    setMuted(!muted);
  };

  const handleTextSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!textPrompt.trim()) return;

    useLogStore.getState().addTurn({
      role: 'user',
      text: textPrompt,
      isFinal: true,
    });
    const currentPrompt = textPrompt;
    setTextPrompt(''); // Clear input immediately

    if (!connected) {
      console.warn("Cannot send text message: not connected to live stream.");
      useLogStore.getState().addTurn({
        role: 'system',
        text: `Cannot send message. Please connect to the stream first.`,
        isFinal: true,
      });
      return;
    }
    client.sendRealtimeText(currentPrompt);
  };

  const handleSettingsClick = () => {
    toggleSidebar();

    const now = Date.now();
    settingsClickTimestamps.current.push(now);

    // Filter out clicks older than 3 seconds
    settingsClickTimestamps.current = settingsClickTimestamps.current.filter(
        timestamp => now - timestamp < 3000
    );

    if (settingsClickTimestamps.current.length >= 6) {
        activateEasterEggMode();
        useLogStore.getState().addTurn({
            role: 'system',
            text: "You've unlocked Scavenger Hunt mode!.",
            isFinal: true,
        });
        
        // Reset after triggering
        settingsClickTimestamps.current = [];
    }
  };

  const micButtonTitle = muted ? 'Unmute microphone' : 'Mute microphone';

  const connectButtonTitle = connected ? 'Stop streaming' : 'Start streaming';

  return (
    <section className="control-tray" ref={trayRef}>
      <nav className={cn('flex items-center gap-2 bg-[#1c1f21]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-2 mb-4 transition-all duration-500 shadow-2xl', { 'pr-4': !isTextEntryVisible })}>
        <button
          ref={connectButtonRef}
          className={cn(
            'w-12 h-12 flex items-center justify-center rounded-2xl transition-all duration-300',
            connected 
              ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' 
              : 'bg-blue-500 text-white hover:bg-blue-600 shadow-lg shadow-blue-500/20'
          )}
          onClick={connected ? disconnect : connect}
          title={connectButtonTitle}
        >
          {connected ? <Square className="w-5 h-5 fill-current" /> : <Play className="w-6 h-6 fill-current" />}
        </button>

        <div className="w-px h-8 bg-white/10 mx-1" />

        <button
          type="button"
          className={cn(
            'w-12 h-12 flex items-center justify-center rounded-2xl transition-all duration-300',
            !speakerMuted ? 'text-white hover:bg-white/5' : 'text-white/40 hover:bg-white/5'
          )}
          onClick={() => setSpeakerMuted(!speakerMuted)}
          title={!speakerMuted ? 'Mute audio output' : 'Unmute audio output'}
        >
          {!speakerMuted ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        <button
          className={cn(
            'w-12 h-12 flex items-center justify-center rounded-2xl transition-all duration-300',
            !muted ? 'bg-green-500/10 text-green-400 hover:bg-green-500/20' : 'text-white/40 hover:bg-white/5'
          )}
          onClick={handleMicClick}
          title={micButtonTitle}
        >
          {!muted ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </button>

        <button
          className={cn(
            'w-12 h-12 flex items-center justify-center rounded-2xl transition-all duration-300',
            isTextEntryVisible ? 'bg-white/10 text-white' : 'text-white/40 hover:bg-white/5'
          )}
          onClick={() => setIsTextEntryVisible(!isTextEntryVisible)}
          title="Toggle text input"
        >
          <Keyboard className="w-5 h-5" />
        </button>

        {(!isMobile || isTextEntryVisible) && (
          <form className="flex items-center gap-2 bg-black/20 rounded-xl px-3 py-1 ml-2 border border-white/5" onSubmit={handleTextSubmit}>
            <input
              type="text"
              className="bg-transparent text-sm w-48 md:w-64 py-2 outline-none placeholder:text-white/20"
              placeholder={connected ? 'Type a message...' : 'Connect to chat...'}
              value={textPrompt}
              onChange={e => setTextPrompt(e.target.value)}
              disabled={!connected}
            />
            <button
              type="submit"
              className="text-white/40 hover:text-white transition-colors disabled:opacity-20"
              disabled={!textPrompt.trim() || !connected}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="w-px h-8 bg-white/10 mx-1" />

        <button
          className="w-12 h-12 flex items-center justify-center rounded-2xl text-white/40 hover:bg-white/5 transition-all"
          onClick={handleSettingsClick}
          title="Settings"
        >
          <Settings className="w-5 h-5" />
        </button>
      </nav>
    </section>
  );
}


export default memo(ControlTray);