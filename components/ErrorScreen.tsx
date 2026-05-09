/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { useLiveAPIContext } from '@/contexts/LiveAPIContext';
import React, { useEffect, useState } from 'react';
import { AlertCircle, X, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface ExtendedErrorType {
  code?: number;
  message?: string;
  status?: string;
}

export default function ErrorScreen() {
  const { client } = useLiveAPIContext();
  const [error, setError] = useState<{ message?: string } | null>(null);

  useEffect(() => {
    function onError(error: ErrorEvent) {
      console.error(error);
      setError(error);
    }

    client.on('error', onError);

    return () => {
      client.off('error', onError);
    };
  }, [client]);

  const quotaErrorMessage =
    'Gemini Live API has a daily limit in AI Studio. Please return tomorrow to continue your journey.';

  let errorMessage = 'An unexpected error occurred while connecting to the stream.';
  let rawMessage: string | null = error?.message || null;
  let tryAgainOption = true;
  
  if (error?.message?.includes('RESOURCE_EXHAUSTED')) {
    errorMessage = quotaErrorMessage;
    rawMessage = null;
    tryAgainOption = false;
  }

  if (!error) {
    return null;
  }

  return (
    <AnimatePresence>
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
      >
        <motion.div 
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          className="w-full max-w-md bg-[#1c1f21] border border-white/10 rounded-3xl p-8 shadow-2xl overflow-hidden relative"
        >
          <div className="absolute top-0 left-0 w-full h-1 bg-red-500/50" />
          
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-6">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            
            <h2 className="text-2xl font-bold mb-4 tracking-tight">Well, this is awkward...</h2>
            
            <p className="text-white/60 mb-8 leading-relaxed">
              {errorMessage}
            </p>

            {rawMessage && (
              <div className="w-full text-left p-4 bg-black/20 rounded-xl mb-8">
                <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-1">Raw Message</p>
                <div className="text-[11px] font-mono text-white/40 break-all leading-relaxed line-clamp-3">
                  {rawMessage}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 w-full">
              {tryAgainOption && (
                <button
                  onClick={() => setError(null)}
                  className="flex items-center justify-center gap-2 w-full py-4 bg-white text-black font-semibold rounded-xl hover:bg-neutral-200 transition-all"
                >
                  <RefreshCw className="w-4 h-4" />
                  Try Again
                </button>
              )}
              
              <button
                onClick={() => setError(null)}
                className="w-full py-4 text-white/40 hover:text-white transition-all text-sm font-medium"
              >
                Close Window
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
