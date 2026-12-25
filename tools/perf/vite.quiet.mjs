// the project's own settings without page reloads: other builders save files while a test runs
import base from '../../vite.config.js'
export default { ...base, server: { hmr: false, watch: null, fs: { strict: false } } }
