import React from 'react';
import { Calendar, Clock, MapPin, Sparkles } from 'lucide-react';

export default function MovieSelector({ movies, selectedMovie, onSelectMovie, showtimes, selectedShowtime, onSelectShowtime }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <span>1. Select Movie & Showtime</span>
        </h2>
        <span className="text-xs bg-red-950/80 text-red-400 border border-red-800/60 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> Spider-Man: Brand New Day Premiere Live
        </span>
      </div>

      {/* Movie Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {movies.map((m) => {
          const isSelected = selectedMovie && selectedMovie.id === m.id;
          return (
            <div
              key={m.id}
              onClick={() => onSelectMovie(m)}
              className={`group relative cursor-pointer rounded-lg border p-3 transition-all flex gap-3 ${
                isSelected
                  ? 'border-red-500 bg-red-950/20 shadow-md shadow-red-900/20'
                  : 'border-slate-800 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-800/40'
              }`}
            >
              <img
                src={m.posterUrl}
                alt={m.title}
                className="w-20 h-28 object-cover rounded-md shadow-md border border-slate-700/50 flex-shrink-0"
              />
              <div className="flex flex-col justify-between py-0.5">
                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      {m.rating}
                    </span>
                    <span className="text-xs text-slate-400">{m.genre}</span>
                  </div>
                  <h3 className="font-bold text-sm text-white group-hover:text-red-400 transition-colors line-clamp-2">
                    {m.title}
                  </h3>
                </div>
                <div className="text-xs text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-500" />
                  <span>{m.durationMinutes} mins</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Showtimes for selected movie */}
      {selectedMovie && (
        <div className="pt-4 border-t border-slate-800">
          <div className="flex items-center gap-2 mb-3 text-xs text-slate-400">
            <MapPin className="w-3.5 h-3.5 text-red-500" />
            <span>CUET Grand Cinema — Hall 1</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {showtimes.map((st) => {
              const isSelected = selectedShowtime && selectedShowtime.id === st.id;
              return (
                <button
                  key={st.id}
                  onClick={() => onSelectShowtime(st)}
                  className={`px-4 py-2 rounded-lg font-medium text-xs border transition-all flex flex-col items-center gap-0.5 cursor-pointer ${
                    isSelected
                      ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-600/30 ring-2 ring-red-400/30'
                      : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:border-slate-500 hover:bg-slate-700/60'
                  }`}
                >
                  <span className="font-bold">{st.displayTime}</span>
                  <span className="text-[10px] opacity-80">BDT {st.price}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
