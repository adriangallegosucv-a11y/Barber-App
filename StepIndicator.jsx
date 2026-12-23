import { Check } from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Barbero' },
  { id: 2, label: 'Servicio' },
  { id: 3, label: 'Horario' },
  { id: 4, label: 'Pago' },
  { id: 5, label: 'Listo' },
];

export default function StepIndicator({ currentStep, onStepClick }) {
  return (
    <nav aria-label="Progreso de reserva" className="w-full">
      <ol className="flex items-center justify-between gap-1 sm:gap-2">
        {STEPS.map((step, index) => {
          const isCompleted = currentStep > step.id;
          const isActive = currentStep === step.id;
          const canJump =
            currentStep < 5 && step.id < currentStep && typeof onStepClick === 'function';

          return (
            <li key={step.id} className="flex flex-1 items-center last:flex-none">
              <button
                type="button"
                disabled={!canJump}
                onClick={() => canJump && onStepClick(step.id)}
                className={`group flex flex-col items-center gap-1.5 sm:flex-row sm:gap-2 ${
                  canJump ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-all duration-200 sm:h-8 sm:w-8 ${
                    isActive
                      ? 'border-royal-400 bg-royal-500 text-white shadow-[0_0_20px_-4px_rgba(37,99,235,0.85)]'
                      : isCompleted
                        ? 'border-royal-500/60 bg-royal-500/20 text-royal-300 group-hover:bg-royal-500/30'
                        : 'border-obsidian-700 bg-obsidian-900 text-zinc-500'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : step.id}
                </span>
                <span
                  className={`text-[11px] font-medium transition-colors sm:text-xs ${
                    isActive
                      ? 'text-white'
                      : isCompleted
                        ? 'text-royal-300'
                        : 'text-zinc-500'
                  }`}
                >
                  {step.label}
                </span>
              </button>

              {index < STEPS.length - 1 && (
                <div
                  className={`mx-1.5 mb-5 h-px flex-1 transition-colors sm:mx-3 sm:mb-0 ${
                    isCompleted ? 'bg-royal-500/60' : 'bg-obsidian-700'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
