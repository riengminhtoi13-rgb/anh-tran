import { useState } from 'react';
import { CheckCircle2, HelpCircle, Loader2, RefreshCw, XCircle } from 'lucide-react';
import type { QuizData } from '../types/studio';

interface PostVideoQuizProps {
  quiz?: QuizData;
  loading: boolean;
  onGenerateQuiz: () => void;
}

export function PostVideoQuiz({ quiz, loading, onGenerateQuiz }: PostVideoQuizProps) {
  const [mcqAnswers, setMcqAnswers] = useState<Record<number, number>>({});
  const [tfAnswer, setTfAnswer] = useState<boolean | null>(null);
  const [practicalAnswer, setPracticalAnswer] = useState<number | null>(null);

  if (!quiz) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
        <HelpCircle className="w-8 h-8 text-violet-600 mx-auto" />
        <h3 className="text-base font-semibold text-slate-900">
          Bộ câu hỏi kiểm tra nhanh sau video
        </h3>
        <p className="text-sm text-slate-600 max-w-xl mx-auto">
          AI tự động tạo 3 câu trắc nghiệm, 1 câu đúng/sai và 1 câu vận dụng thực tế kèm giải thích chi tiết ngay khi học sinh xem xong video.
        </p>
        <button
          type="button"
          onClick={onGenerateQuiz}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {loading ? 'Đang tạo bộ câu hỏi...' : 'Tạo bộ câu hỏi kiểm tra'}
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Kiểm tra nhanh sau bài học (5 câu hỏi)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            3 câu trắc nghiệm · 1 câu đúng/sai · 1 câu vận dụng thực tế
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMcqAnswers({});
            setTfAnswer(null);
            setPracticalAnswer(null);
            onGenerateQuiz();
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Tạo bộ câu hỏi mới
        </button>
      </div>

      {/* 3 MCQs */}
      <div className="space-y-5">
        {quiz.mcqs.map((item, qIdx) => {
          const picked = mcqAnswers[qIdx];
          const answered = picked !== undefined;
          const isCorrect = picked === item.correctIndex;
          return (
            <div key={qIdx} className="space-y-2.5">
              <div className="text-sm font-medium text-slate-900">
                Câu {qIdx + 1} (Trắc nghiệm): {item.question}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {item.options.map((opt, optIdx) => {
                  const selected = picked === optIdx;
                  const rightOption = optIdx === item.correctIndex;
                  let style = 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700';
                  if (answered) {
                    if (rightOption) {
                      style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                    } else if (selected) {
                      style = 'border-rose-400 bg-rose-50 text-rose-900';
                    }
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => setMcqAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                      className={`text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors ${style}`}
                    >
                      <span className="font-mono-math font-semibold mr-2">
                        {String.fromCharCode(65 + optIdx)}.
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <div
                  className={`flex items-start gap-2 text-xs p-3 rounded-lg border ${
                    isCorrect
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50/70 border-rose-200 text-rose-900'
                  }`}
                >
                  {isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className="font-semibold">
                      {isCorrect ? 'Chính xác! ' : 'Chưa chính xác. '}
                    </span>
                    {item.explanation}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 1 True/False */}
      <div className="pt-4 border-t border-slate-100 space-y-2.5">
        <div className="text-sm font-medium text-slate-900">
          Câu 4 (Đúng / Sai): {quiz.trueFalse.statement}
        </div>
        <div className="flex items-center gap-3">
          {[true, false].map((val) => {
            const answered = tfAnswer !== null;
            const isTarget = val === quiz.trueFalse.isTrue;
            let style = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
            if (answered) {
              if (isTarget) style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
              else if (tfAnswer === val) style = 'border-rose-400 bg-rose-50 text-rose-900';
            }
            return (
              <button
                key={String(val)}
                type="button"
                onClick={() => setTfAnswer(val)}
                className={`px-5 py-2 rounded-lg border text-sm font-medium transition-colors ${style}`}
              >
                {val ? 'Đúng' : 'Sai'}
              </button>
            );
          })}
        </div>
        {tfAnswer !== null && (
          <div
            className={`flex items-start gap-2 text-xs p-3 rounded-lg border ${
              tfAnswer === quiz.trueFalse.isTrue
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-rose-50/70 border-rose-200 text-rose-900'
            }`}
          >
            {tfAnswer === quiz.trueFalse.isTrue ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div>
              <span className="font-semibold">
                {tfAnswer === quiz.trueFalse.isTrue ? 'Chính xác! ' : 'Chưa chính xác. '}
              </span>
              {quiz.trueFalse.explanation}
            </div>
          </div>
        )}
      </div>

      {/* 1 Practical Application */}
      <div className="pt-4 border-t border-slate-100 space-y-2.5">
        <div className="text-sm font-medium text-slate-900">
          Câu 5 (Vận dụng thực tế): {quiz.practical.question}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {quiz.practical.options.map((opt, idx) => {
            const answered = practicalAnswer !== null;
            const isRight = idx === quiz.practical.correctIndex;
            let style = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
            if (answered) {
              if (isRight) style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
              else if (practicalAnswer === idx) style = 'border-rose-400 bg-rose-50 text-rose-900';
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setPracticalAnswer(idx)}
                className={`text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors ${style}`}
              >
                <span className="font-mono-math font-semibold mr-2">
                  {String.fromCharCode(65 + idx)}.
                </span>
                {opt}
              </button>
            );
          })}
        </div>
        {practicalAnswer !== null && (
          <div className="p-3 rounded-lg border bg-indigo-50/70 border-indigo-200 text-xs text-slate-800 space-y-1">
            <div className="font-semibold text-indigo-900">
              {practicalAnswer === quiz.practical.correctIndex
                ? 'Chính xác! Lời giải gợi ý:'
                : 'Chưa chính xác. Lời giải gợi ý:'}
            </div>
            <p>{quiz.practical.explanation}</p>
            <p className="text-indigo-900 font-medium">Đáp án mẫu: {quiz.practical.sampleAnswer}</p>
          </div>
        )}
      </div>
    </div>
  );
}
