/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useEffect, useRef, useState, useCallback } from 'react';
// import WelcomeScreen from '../welcome-screen/WelcomeScreen';
// FIX: Import LiveServerContent to correctly type the content handler.
import { LiveConnectConfig, Modality, LiveServerContent } from '@google/genai';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { motion, AnimatePresence } from 'motion/react';
import { User, Bot, Loader2, Link2, Mic } from 'lucide-react';

import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import {
  useSettings,
  useLogStore,
  useTools,
  ConversationTurn,
  useUI,
} from '@/lib/state';
import { SourcesPopover } from '../sources-popover/sources-popover';
import { GroundingWidget } from '../GroundingWidget';

const formatTimestamp = (date: Date) => {
  const pad = (num: number, size = 2) => num.toString().padStart(size, '0');
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  const milliseconds = pad(date.getMilliseconds(), 3);
  return `${hours}:${minutes}:${seconds}.${milliseconds}`;
};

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


export default function StreamingConsole() {
  const {
    client,
    setConfig,
    heldGroundingChunks,
    clearHeldGroundingChunks,
    heldGroundedResponse,
    clearHeldGroundedResponse,
  } = useLiveAPIContext();
  const { systemPrompt, voice } = useSettings();
  const { tools } = useTools();
  const turns = useLogStore(state => state.turns);
  const { showSystemMessages } = useUI();
  const isAwaitingFunctionResponse = useLogStore(
    state => state.isAwaitingFunctionResponse,
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const isMobile = useMediaQuery('(max-width: 768px)');

  const displayedTurns = showSystemMessages
    ? turns
    : turns.filter(turn => turn.role !== 'system');

  // Set the configuration for the Live API
  useEffect(() => {
    const enabledTools = tools
      .filter(tool => tool.isEnabled)
      .map(tool => ({
        functionDeclarations: [
          {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        ],
      }));
    // Using `any` for config to accommodate `speechConfig`, which is not in the
    // current TS definitions but is used in the working reference example.
    const config: any = {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: voice,
          },
        },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction: {
        parts: [
          {
            text: systemPrompt,
          },
        ],
      },
      tools: enabledTools,
      thinkingConfig: {
        thinkingBudget: 0
      },
    };

    setConfig(config);
  }, [setConfig, systemPrompt, tools, voice]);

  useEffect(() => {
    const { addTurn, updateLastTurn, mergeIntoLastAgentTurn } =
      useLogStore.getState();

    const handleInputTranscription = (text: string, isFinal: boolean) => {
      const turns = useLogStore.getState().turns;
      const last = turns[turns.length - 1];
      if (last && last.role === 'user' && !last.isFinal) {
        updateLastTurn({
          text: last.text + text,
          isFinal,
        });
      } else {
        addTurn({ role: 'user', text, isFinal });
      }
    };

    const handleOutputTranscription = (text: string, isFinal: boolean) => {
      const { turns, updateLastTurn, addTurn, mergeIntoLastAgentTurn } =
        useLogStore.getState();
      const last = turns[turns.length - 1];

      if (last && last.role === 'agent' && !last.isFinal) {
        updateLastTurn({
          text: last.text + text,
          isFinal,
        });
      } else {
        const lastAgentTurnIndex = turns.map(t => t.role).lastIndexOf('agent');
        let shouldMerge = false;
        if (lastAgentTurnIndex !== -1) {
          const subsequentTurns = turns.slice(lastAgentTurnIndex + 1);
          if (
            subsequentTurns.length > 0 &&
            subsequentTurns.every(t => t.role === 'system')
          ) {
            shouldMerge = true;
          }
        }

        const turnData: Omit<ConversationTurn, 'timestamp' | 'role'> = {
          text,
          isFinal,
        };
        if (heldGroundingChunks) {
          turnData.groundingChunks = heldGroundingChunks;
          clearHeldGroundingChunks();
        }
        if (heldGroundedResponse) {
          turnData.toolResponse = heldGroundedResponse;
          clearHeldGroundedResponse();
        }

        if (shouldMerge) {
          mergeIntoLastAgentTurn(turnData);
        } else {
          addTurn({ ...turnData, role: 'agent' });
        }
      }
    };

    const handleContent = (serverContent: LiveServerContent) => {
      const { turns, updateLastTurn, addTurn, mergeIntoLastAgentTurn } =
        useLogStore.getState();
      const text =
        serverContent.modelTurn?.parts
          ?.map((p: any) => p.text)
          .filter(Boolean)
          .join('') ?? '';
      const groundingChunks = serverContent.groundingMetadata?.groundingChunks;

      if (!text && !groundingChunks) return;

      const last = turns[turns.length - 1];

      if (last?.role === 'agent' && !last.isFinal) {
        const updatedTurn: Partial<ConversationTurn> = {
          text: last.text + text,
        };
        if (groundingChunks) {
          updatedTurn.groundingChunks = [
            ...(last.groundingChunks || []),
            ...groundingChunks,
          ];
        }
        updateLastTurn(updatedTurn);
      } else {
        const lastAgentTurnIndex = turns.map(t => t.role).lastIndexOf('agent');
        let shouldMerge = false;
        if (lastAgentTurnIndex !== -1) {
          const subsequentTurns = turns.slice(lastAgentTurnIndex + 1);
          if (
            subsequentTurns.length > 0 &&
            subsequentTurns.every(t => t.role === 'system')
          ) {
            shouldMerge = true;
          }
        }

        const newTurnData: Omit<ConversationTurn, 'timestamp' | 'role'> = {
          text,
          isFinal: false,
          groundingChunks,
        };
        if (heldGroundingChunks) {
          const combinedChunks = [
            ...(heldGroundingChunks || []),
            ...(newTurnData.groundingChunks || []),
          ];
          newTurnData.groundingChunks = combinedChunks;
          clearHeldGroundingChunks();
        }
        if (heldGroundedResponse) {
          newTurnData.toolResponse = heldGroundedResponse;
          clearHeldGroundedResponse();
        }

        if (shouldMerge) {
          mergeIntoLastAgentTurn(newTurnData);
        } else {
          addTurn({ ...newTurnData, role: 'agent' });
        }
      }
    };

    const handleTurnComplete = () => {
      const turns = useLogStore.getState().turns;
      // FIX: Replace .at(-1) with array indexing for broader compatibility.
      const last = turns[turns.length - 1];
      if (last && !last.isFinal) {
        updateLastTurn({ isFinal: true });
      }
    };

    client.on('inputTranscription', handleInputTranscription);
    client.on('outputTranscription', handleOutputTranscription);
    client.on('content', handleContent);
    client.on('turncomplete', handleTurnComplete);
    client.on('generationcomplete', handleTurnComplete);

    return () => {
      client.off('inputTranscription', handleInputTranscription);
      client.off('outputTranscription', handleOutputTranscription);
      client.off('content', handleContent);
      client.off('turncomplete', handleTurnComplete);
      client.off('generationcomplete', handleTurnComplete);
    };
  }, [
    client,
    heldGroundingChunks,
    clearHeldGroundingChunks,
    heldGroundedResponse,
    clearHeldGroundedResponse,
  ]);

  useEffect(() => {
    if (scrollRef.current) {
      // The widget has a 300ms transition for max-height. We need to wait
      // for that transition to finish before we can accurately scroll to the bottom.
      const scrollTimeout = setTimeout(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      }, 350); // A little longer than the transition duration

      return () => clearTimeout(scrollTimeout);
    }
  }, [turns, isAwaitingFunctionResponse]);

  return (
    <div className="flex-1 overflow-hidden flex flex-col pt-4">
      {displayedTurns.length === 0 && !isAwaitingFunctionResponse ? (
        <div className="flex-1 flex items-center justify-center p-12 text-center text-white/20">
          <div className="max-w-xs space-y-4">
            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto border border-white/10">
              <Mic className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium">Connect and speak to start your journey.</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-6 space-y-6 scroll-smooth" ref={scrollRef}>
          <AnimatePresence initial={false}>
            {displayedTurns.map((t) => {
              if (t.role === 'system') {
                return (
                  <motion.div
                    key={t.timestamp.toISOString()}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-4 bg-white/5 border border-white/10 rounded-2xl text-xs text-white/40 italic flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between opacity-50">
                      <span className="uppercase tracking-widest font-bold">System Log</span>
                      <span className="font-mono">{formatTimestamp(t.timestamp)}</span>
                    </div>
                    <div className="prose prose-invert prose-sm max-w-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{t.text}</ReactMarkdown>
                    </div>
                  </motion.div>
                )
              }
              const widgetToken =
                t.toolResponse?.candidates?.[0]?.groundingMetadata
                   ?.googleMapsWidgetContextToken;
              
              let sources: { uri: string; title: string }[] = [];
              if (t.groundingChunks) {
                sources =
                   t.groundingChunks
                    .map(chunk => {
                      const source = chunk.web || chunk.maps;
                      if (source && source.uri) {
                        return {
                          uri: source.uri,
                          title: source.title || source.uri,
                        };
                      }
                      return null;
                    })
                    .filter((s): s is { uri: string; title: string } => s !== null);

                if (t.groundingChunks.length === 1) {
                  const chunk = t.groundingChunks[0];
                  // The type for `placeAnswerSources` might be missing or incomplete. Use `any` for safety.
                  const placeAnswerSources = (chunk.maps as any)?.placeAnswerSources;
                  if (
                    placeAnswerSources &&
                    Array.isArray(placeAnswerSources.reviewSnippets)
                  ) {
                    const reviewSources = placeAnswerSources.reviewSnippets
                      .map((review: any) => {
                        if (review.googleMapsUri && review.title) {
                          return {
                            uri: review.googleMapsUri,
                            title: review.title,
                          };
                        }
                        return null;
                      })
                      .filter((s): s is { uri: string; title: string } => s !== null);
                    sources.push(...reviewSources);
                  }
                }
              }

              const hasSources = sources.length > 0;

              return (
                <motion.div
                  key={t.timestamp.toISOString()}
                  initial={{ opacity: 0, x: t.role === 'user' ? 20 : -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`flex gap-4 ${t.role === 'user' ? 'flex-row-reverse' : 'flex-row'} items-start`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${t.role === 'user' ? 'bg-blue-500 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-white/5 border-white/10 text-white/60'}`}>
                    {t.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                  </div>
                  
                  <div className={`flex flex-col gap-2 max-w-[80%] ${t.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`px-5 py-4 rounded-3xl text-sm leading-relaxed ${
                      t.role === 'user' 
                        ? 'bg-blue-500 text-white rounded-tr-none shadow-xl' 
                        : 'bg-white/5 border border-white/10 text-white/90 rounded-tl-none backdrop-blur-md'
                    } ${!t.isFinal ? 'opacity-60 overflow-hidden relative after:absolute after:inset-0 after:bg-gradient-to-r after:from-transparent after:via-white/5 after:to-transparent after:animate-[shimmer_2s_infinite]' : ''}`}>
                      <div className="prose prose-invert prose-sm max-w-none prose-p:leading-relaxed prose-a:text-blue-300">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {t.text}
                        </ReactMarkdown>
                      </div>
                      
                      {hasSources && (
                        <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap gap-2">
                           <SourcesPopover
                            className="bg-white/5 hover:bg-white/10 text-white/60 text-[10px] px-2 py-1 rounded-full transition-colors flex items-center gap-1 border border-white/5"
                            sources={sources}
                          />
                        </div>
                      )}
                    </div>

                    {widgetToken && !isMobile && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="w-full mt-2 bg-white/5 rounded-2xl overflow-hidden border border-white/10"
                      >
                        <GroundingWidget
                          contextToken={widgetToken}
                          mapHidden={true}
                        />
                      </motion.div>
                    )}
                    
                    <span className="text-[10px] font-mono text-white/20 mt-1 uppercase tracking-widest">
                      {t.role} • {formatTimestamp(t.timestamp)}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          
          {isAwaitingFunctionResponse && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 px-4 py-3 bg-white/5 border border-white/10 rounded-2xl w-fit"
            >
              <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
              <span className="text-xs text-white/40 font-medium">Consulting Maps...</span>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}
