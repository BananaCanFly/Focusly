import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    rollupOptions: {
      output: {
        // 仅调整产物边界：框架、请求库和图表库可独立缓存，不改变加载顺序与业务行为。
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('/zrender/')) return 'vendor-zrender'
          if (id.includes('/echarts/')) return 'vendor-echarts'
          if (id.includes('/axios/')) return 'vendor-axios'
          if (id.includes('/vue/') || id.includes('/@vue/')) return 'vendor-vue'
          return 'vendor'
        },
      },
    },
  },
})
