'use client';

import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';

interface AISideMenuProps {
    fingerprint: Record<string, unknown> | null;
    isOpen: boolean;
    onToggle: () => void;
}

interface TopicBook {
    topic: string;
    book: string;
    isLoading: boolean;
}

export default function AISideMenu({ fingerprint, isOpen, onToggle }: AISideMenuProps) {
    const [aiResponse, setAiResponse] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);
    const [hasAnalyzed, setHasAnalyzed] = useState(false);
    const [topicBooks, setTopicBooks] = useState<TopicBook[]>([]);
    const [booksLoading, setBooksLoading] = useState(false);
    const [booksError, setBooksError] = useState<string | null>(null);
    const responseRef = useRef<HTMLDivElement>(null);

    // Fetch book recommendation for a topic (streaming)
    const fetchBookForTopic = async (topic: string, index: number) => {
        try {
            console.log(`Fetching book for topic: ${topic}`);
            const response = await fetch(`/api/ai/books?topic=${encodeURIComponent(topic)}`);

            if (!response.ok) {
                console.error(`Books API failed for topic: ${topic}`, response.status);
                setTopicBooks((prev) => {
                    const updated = [...prev];
                    updated[index] = { ...updated[index], book: 'Failed to load recommendation', isLoading: false };
                    return updated;
                });
                return;
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            if (!reader) return;

            let bookContent = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        if (data === '[DONE]') continue;

                        try {
                            const parsed = JSON.parse(data);
                            if (parsed.text) {
                                bookContent += parsed.text;
                                setTopicBooks((prev) => {
                                    const updated = [...prev];
                                    updated[index] = { ...updated[index], book: bookContent };
                                    return updated;
                                });
                            }
                        } catch {
                            // Ignore parse errors
                        }
                    }
                }
            }

            setTopicBooks((prev) => {
                const updated = [...prev];
                updated[index] = { ...updated[index], isLoading: false };
                return updated;
            });
        } catch (error) {
            console.error(`Failed to fetch book for topic ${topic}:`, error);
            setTopicBooks((prev) => {
                const updated = [...prev];
                updated[index] = { ...updated[index], book: 'Failed to load recommendation', isLoading: false };
                return updated;
            });
        }
    };

    // Fetch topics and then books for each topic
    const fetchTopicsAndBooks = async () => {
        if (!fingerprint) return;

        setBooksLoading(true);
        setBooksError(null);
        setTopicBooks([]);

        try {
            console.log('Fetching topics...');

            // Fetch topics
            const topicsResponse = await fetch('/api/ai/topics', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fingerprint),
            });

            if (!topicsResponse.ok) {
                const errorText = await topicsResponse.text();
                console.error('Topics API failed:', topicsResponse.status, errorText);
                setBooksError(`Failed to fetch topics: ${topicsResponse.status}`);
                setBooksLoading(false);
                return;
            }

            const topicsText = await topicsResponse.text();
            console.log('Topics response:', topicsText);

            // Parse topics from format ['topic1', 'topic2', 'topic3']
            let topics: string[] = [];
            try {
                // Try to parse as JSON array
                topics = JSON.parse(topicsText.replace(/'/g, '"'));
            } catch {
                // Fallback: extract from string format
                const matches = topicsText.match(/['"]([^'"]+)['"]/g);
                if (matches) {
                    topics = matches.map((m) => m.replace(/['"]/g, ''));
                }
            }

            console.log('Parsed topics:', topics);

            if (topics.length === 0) {
                setBooksError('No topics generated');
                setBooksLoading(false);
                return;
            }

            // Initialize topic books state
            const initialTopicBooks: TopicBook[] = topics.map((topic) => ({
                topic,
                book: '',
                isLoading: true,
            }));
            setTopicBooks(initialTopicBooks);
            setBooksLoading(false);

            // Fetch book for each topic sequentially
            for (let i = 0; i < topics.length; i++) {
                await fetchBookForTopic(topics[i], i);
            }
        } catch (error) {
            console.error('Failed to fetch topics:', error);
            setBooksError(`Error: ${error}`);
            setBooksLoading(false);
        }
    };

    const analyzeFingerprint = async () => {
        if (!fingerprint || isLoading) return;

        setIsLoading(true);
        setAiResponse('');
        setHasAnalyzed(true);
        setTopicBooks([]);
        setBooksError(null);

        try {
            const response = await fetch('/api/ai/profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fingerprint),
            });

            if (!response.ok) {
                throw new Error('Failed to get AI analysis');
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();

            if (!reader) {
                throw new Error('No response body');
            }

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        if (data === '[DONE]') continue;

                        try {
                            const parsed = JSON.parse(data);
                            if (parsed.text) {
                                setAiResponse((prev) => prev + parsed.text);
                            }
                        } catch {
                            // Ignore parse errors
                        }
                    }
                }
            }

            setIsLoading(false);

            // After profile is done, fetch topics and books
            console.log('Profile done, fetching topics and books...');
            await fetchTopicsAndBooks();
        } catch (error) {
            console.error('AI analysis failed:', error);
            setAiResponse('Failed to analyze fingerprint. Make sure GITHUB_API_KEY is configured.');
            setIsLoading(false);
        }
    };

    // Auto-scroll as content streams in
    useEffect(() => {
        if (responseRef.current) {
            responseRef.current.scrollTop = responseRef.current.scrollHeight;
        }
    }, [aiResponse, topicBooks]);

    const allBooksLoaded = topicBooks.length > 0 && topicBooks.every((tb) => !tb.isLoading);

    return (
        <>
            {/* Toggle Button */}
            <button
                onClick={onToggle}
                className="fixed left-0 top-1/2 -translate-y-1/2 z-50 bg-zinc-800 hover:bg-zinc-700 text-white px-2 py-4 rounded-r-lg shadow-lg transition-all"
                style={{ left: isOpen ? '40vw' : '0' }}
            >
                <span className="text-lg">{isOpen ? '◀' : '🤖'}</span>
            </button>

            {/* Side Menu */}
            <div
                className={`fixed left-0 top-0 h-full bg-zinc-900 border-r border-zinc-800 shadow-2xl z-40 transition-transform duration-300 ${isOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                style={{ width: '40vw', minWidth: '320px', maxWidth: '600px' }}
            >
                <div className="flex flex-col h-full">
                    {/* Header */}
                    <div className="p-4 border-b border-zinc-800">
                        <h2 className="text-lg font-semibold flex items-center gap-2">
                            <span>🤖</span> AI Profile Analysis
                        </h2>
                        <p className="text-sm text-zinc-400 mt-1">
                            See what AI can infer about you
                        </p>
                    </div>

                    {/* Content */}
                    <div ref={responseRef} className="flex-1 overflow-y-auto p-4">
                        {!hasAnalyzed ? (
                            <div className="text-center text-zinc-500 mt-8">
                                <p className="mb-4">Click analyze to see AI insights about your digital fingerprint</p>
                            </div>
                        ) : isLoading && !aiResponse ? (
                            <div className="flex items-center justify-center h-32">
                                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
                            </div>
                        ) : (
                            <>
                                {/* Profile Analysis */}
                                <div className="prose prose-sm prose-invert max-w-none">
                                    <ReactMarkdown>{aiResponse}</ReactMarkdown>
                                    {isLoading && (
                                        <span className="inline-block w-2 h-4 bg-blue-500 animate-pulse ml-1"></span>
                                    )}
                                </div>

                                {/* Topics and Books Section */}
                                {!isLoading && (
                                    <div className="mt-6 pt-4 border-t border-zinc-800">
                                        <h3 className="text-sm font-semibold text-zinc-300 mb-3 flex items-center gap-2">
                                            <span>📚</span> Personalized Reading
                                        </h3>

                                        {booksLoading && topicBooks.length === 0 && (
                                            <div className="flex items-center gap-2 text-zinc-500 text-sm">
                                                <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-blue-500"></div>
                                                <span>Generating personalized topics...</span>
                                            </div>
                                        )}

                                        {booksError && (
                                            <div className="text-red-400 text-sm mb-2">{booksError}</div>
                                        )}

                                        {topicBooks.map((tb, index) => (
                                            <div key={index} className="mb-4 p-3 bg-zinc-800/50 rounded-lg">
                                                <div className="text-xs font-medium text-blue-400 mb-2">
                                                    Topic {index + 1}: {tb.topic}
                                                </div>
                                                {tb.isLoading ? (
                                                    <div className="flex items-center gap-2 text-zinc-500 text-xs">
                                                        <div className="animate-spin rounded-full h-3 w-3 border-t border-b border-blue-500"></div>
                                                        <span>Fetching recommendation...</span>
                                                    </div>
                                                ) : (
                                                    <div className="prose prose-xs prose-invert max-w-none text-sm">
                                                        <ReactMarkdown>{tb.book}</ReactMarkdown>
                                                    </div>
                                                )}
                                            </div>
                                        ))}

                                        {/* Note at the end */}
                                        {allBooksLoaded && (
                                            <p className="text-xs text-zinc-500 mt-4 italic">
                                                These recommendations are based on well-established books related to your profiling.
                                                If a link becomes outdated or inaccessible, searching the book title on the respective platform should yield the correct page.
                                            </p>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Analyze Button */}
                    <div className="p-4 border-t border-zinc-800">
                        <button
                            onClick={analyzeFingerprint}
                            disabled={!fingerprint || isLoading}
                            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white font-medium py-2 px-4 rounded-lg transition-colors"
                        >
                            {isLoading ? 'Analyzing...' : hasAnalyzed ? 'Re-analyze' : 'Analyze My Fingerprint'}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}
