/**
 * Professional Color Helper
 * Generates consistent, readable colors for professionals based on ID or name
 * Uses a dark-theme-friendly palette
 */

// Dark-theme-friendly color palette (avoiding very light colors)
const PROFESSIONAL_COLORS = [
  { bg: 'bg-blue-950/60', text: 'text-blue-300', border: 'border-blue-500/40', name: 'Azul' },
  { bg: 'bg-emerald-950/60', text: 'text-emerald-300', border: 'border-emerald-500/40', name: 'Verde' },
  { bg: 'bg-purple-950/60', text: 'text-purple-300', border: 'border-purple-500/40', name: 'Roxo' },
  { bg: 'bg-orange-950/60', text: 'text-orange-300', border: 'border-orange-500/40', name: 'Laranja' },
  { bg: 'bg-pink-950/60', text: 'text-pink-300', border: 'border-pink-500/40', name: 'Rosa' },
  { bg: 'bg-cyan-950/60', text: 'text-cyan-300', border: 'border-cyan-500/40', name: 'Ciano' },
  { bg: 'bg-yellow-900/60', text: 'text-yellow-300', border: 'border-yellow-500/40', name: 'Amarelo Escuro' },
];

/**
 * Simple hash function to generate a consistent color index from a string
 * @param {string} input - Professional ID or name
 * @returns {number} - Index in the color palette
 */
function hashString(input) {
  if (!input) return 0;
  
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  
  return Math.abs(hash) % PROFESSIONAL_COLORS.length;
}

/**
 * Get a consistent color object for a professional
 * @param {string} professionalIdOrName - Professional ID or name
 * @returns {object} - Color object with bg, text, border, and name properties
 */
export function getProfessionalColor(professionalIdOrName) {
  const index = hashString(professionalIdOrName);
  return PROFESSIONAL_COLORS[index];
}

/**
 * Get all available colors with their assigned professionals
 * @param {array} professionals - Array of professional objects with id and name
 * @returns {array} - Array of {color, professional} pairs
 */
export function getProfessionalColorLegend(professionals) {
  if (!Array.isArray(professionals) || professionals.length === 0) {
    return [];
  }

  const legend = professionals.map(prof => ({
    professional: prof.name || prof.id || 'Sem nome',
    color: getProfessionalColor(prof.id || prof.name),
    id: prof.id
  }));

  // Remove duplicates based on professional name
  return legend.filter((item, index, arr) => 
    index === arr.findIndex(t => t.professional === item.professional)
  );
}

export default { getProfessionalColor, getProfessionalColorLegend };
