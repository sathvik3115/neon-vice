// on a small machine: fewer takes, a lower rate, and one channel for everything that has a place in the world
export const slim = (d) => { const r = d.rate || 32000; return { ...d, n: Math.max(d.least || 1, Math.ceil((d.n || 1) * 0.6)), rate: r > 24000 ? 24000 : r > 16000 ? 16000 : r, stereo: d.ui ? d.stereo : 0 } }
