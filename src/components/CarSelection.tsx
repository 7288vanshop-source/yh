import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { CAR_CATEGORIES, CARS, getCarById } from '../game/cars';
import { CarCategory } from '../game/carTypes';
import { CarCard } from './CarCard';
import { CarPreview3D } from './CarPreview3D';

interface CarSelectionProps {
  selectedCarId: string;
  cameraSensitivity: number;
  onSelectCar: (id: string) => void;
  onConfirmCar: () => void;
}

function RatingBar({ label, value, colorClass }: { label: string; value: number; colorClass: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-[11px] font-mono">
        <span className="text-slate-400 uppercase tracking-wider">{label}</span>
        <span className="text-white font-semibold tabular-nums">{value}</span>
      </div>
      <div className="w-full h-2 bg-white/10 overflow-hidden">
        <div className={`h-full transition-all duration-300 ${colorClass}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function CarSelection({
  selectedCarId,
  cameraSensitivity,
  onSelectCar,
  onConfirmCar,
}: CarSelectionProps) {
  const [category, setCategory] = useState<'All' | CarCategory>('All');
  const stripRef = useRef<HTMLDivElement | null>(null);

  const filteredCars = useMemo(() => {
    return category === 'All' ? CARS : CARS.filter((c) => c.category === category);
  }, [category]);

  const selectedCar = getCarById(selectedCarId);

  const stepCar = (dir: -1 | 1) => {
    const idx = CARS.findIndex((c) => c.id === selectedCar.id);
    const nextIdx = (idx + dir + CARS.length) % CARS.length;
    onSelectCar(CARS[nextIdx].id);
  };

  const scrollStrip = (delta: number) => {
    stripRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#060a12] animate-page-enter overflow-hidden">
      {/* Main 3-Column Showroom Area */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[270px_1fr_300px] overflow-hidden">
        {/* LEFT SIDE: Vertical Category Selector + Vehicle List */}
        <aside className="hidden lg:flex flex-col border-r border-white/10 bg-[rgba(8,12,22,0.92)] min-h-0">
          <div className="p-3 border-b border-white/10">
            <div className="text-[10px] font-mono tracking-widest text-cyan-400 uppercase mb-2">
              Category
            </div>
            <div className="flex flex-col gap-1">
              {CAR_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 text-left text-xs font-display font-semibold tracking-wider uppercase transition-colors cursor-pointer flex items-center justify-between ${
                    category === cat
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <span>{cat}</span>
                  <span className="text-[10px] font-mono opacity-75">
                    {cat === 'All' ? CARS.length : CARS.filter((c) => c.category === cat).length}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
            {filteredCars.map((car) => (
              <CarCard
                key={car.id}
                car={car}
                selected={car.id === selectedCar.id}
                onSelect={onSelectCar}
                variant="vertical"
              />
            ))}
          </div>
        </aside>

        {/* CENTER: Large Interactive 3D Showroom */}
        <section className="relative min-h-[260px] flex flex-col bg-[#090e18] overflow-hidden">
          {/* Header Overlay over Showroom */}
          <div className="pointer-events-none absolute top-4 left-5 right-5 z-10 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono tracking-widest uppercase">
                <span className="px-1.5 py-0.5 bg-amber-400 text-slate-950 font-bold">
                  CLASS {selectedCar.classCode}
                </span>
                <span className="text-cyan-300">{selectedCar.category}</span>
                <span className="text-slate-400">· {selectedCar.year}</span>
              </div>
              <h1 className="font-display italic font-bold text-3xl md:text-4xl text-white mt-1 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                {selectedCar.manufacturer}{' '}
                <span className="text-amber-400">{selectedCar.name}</span>
              </h1>
            </div>

            <div className="hidden sm:block text-right font-mono bg-[rgba(6,10,18,0.65)] border border-white/15 px-3 py-1.5">
              <div className="text-[9px] text-slate-400 uppercase">Perf Rank</div>
              <div className="text-xl font-bold text-cyan-300 tabular-nums leading-tight">
                {selectedCar.rank}
              </div>
            </div>
          </div>

          <CarPreview3D
            car={selectedCar}
            cameraSensitivity={cameraSensitivity}
            className="flex-1 w-full h-full"
          />

          <div className="pointer-events-none absolute bottom-3 left-4 text-[10px] font-mono text-slate-400 uppercase tracking-wider">
            Drag to rotate · Scroll to zoom
          </div>
        </section>

        {/* RIGHT SIDE: Vehicle Specifications */}
        <aside className="border-t lg:border-t-0 lg:border-l border-white/10 bg-[rgba(8,12,22,0.94)] p-4 flex flex-col gap-4 overflow-y-auto">
          <div>
            <div className="text-[10px] font-mono tracking-widest text-amber-400 uppercase">
              Performance Ratings
            </div>
            <div className="flex flex-col gap-2.5 mt-2.5">
              <RatingBar label="Top Speed" value={selectedCar.ratings.topSpeed} colorClass="bg-amber-400" />
              <RatingBar label="Acceleration" value={selectedCar.ratings.acceleration} colorClass="bg-cyan-400" />
              <RatingBar label="Handling" value={selectedCar.ratings.handling} colorClass="bg-emerald-400" />
              <RatingBar label="Nitro" value={selectedCar.ratings.nitro} colorClass="bg-violet-400" />
            </div>
          </div>

          <div className="border-t border-white/10 pt-3">
            <div className="text-[10px] font-mono tracking-widest text-cyan-400 uppercase mb-2">
              Technical Specs
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] font-mono">
              <div>
                <div className="text-slate-500 text-[9px] uppercase">Top Speed</div>
                <div className="text-white tabular-nums">{selectedCar.specs.topSpeedKmh} km/h</div>
              </div>
              <div>
                <div className="text-slate-500 text-[9px] uppercase">0–100 km/h</div>
                <div className="text-white tabular-nums">{selectedCar.specs.zeroToHundredSec} s</div>
              </div>
              <div>
                <div className="text-slate-500 text-[9px] uppercase">Power</div>
                <div className="text-white tabular-nums">{selectedCar.specs.powerKw} kW</div>
              </div>
              <div>
                <div className="text-slate-500 text-[9px] uppercase">Torque</div>
                <div className="text-white tabular-nums">{selectedCar.specs.torqueNm} Nm</div>
              </div>
              <div>
                <div className="text-slate-500 text-[9px] uppercase">Weight</div>
                <div className="text-white tabular-nums">{selectedCar.specs.weightKg} kg</div>
              </div>
              <div>
                <div className="text-slate-500 text-[9px] uppercase">Drivetrain</div>
                <div className="text-white truncate">{selectedCar.specs.layout}</div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500 text-[9px] uppercase">Engine</div>
                <div className="text-slate-200">{selectedCar.specs.engine}</div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500 text-[9px] uppercase">Transmission</div>
                <div className="text-slate-200">{selectedCar.specs.transmission}</div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed border-t border-white/10 pt-3">
            {selectedCar.description}
          </p>
        </aside>
      </div>

      {/* BOTTOM BAR: Horizontal Vehicle Cards + Prev/Next + SELECT CAR */}
      <div className="border-t border-white/15 bg-[rgba(5,9,17,0.96)] px-3 md:px-5 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stepCar(-1);
            scrollStrip(-220);
          }}
          aria-label="Previous Vehicle"
          className="w-10 h-16 shrink-0 flex items-center justify-center bg-white/[0.05] hover:bg-cyan-400 hover:text-slate-950 border border-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div ref={stripRef} className="flex-1 overflow-x-auto flex items-stretch gap-2.5 pb-0.5">
          {CARS.map((car) => (
            <CarCard
              key={car.id}
              car={car}
              selected={car.id === selectedCar.id}
              onSelect={onSelectCar}
              variant="horizontal"
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            stepCar(1);
            scrollStrip(220);
          }}
          aria-label="Next Vehicle"
          className="w-10 h-16 shrink-0 flex items-center justify-center bg-white/[0.05] hover:bg-cyan-400 hover:text-slate-950 border border-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onConfirmCar}
          className="h-16 px-5 md:px-7 shrink-0 flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-sm md:text-base tracking-wider uppercase transition-colors cursor-pointer border-2 border-amber-300"
        >
          <Check className="w-5 h-5 stroke-[2.6]" />
          <span>Select Car</span>
        </button>
      </div>
    </div>
  );
}
