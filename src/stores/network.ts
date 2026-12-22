import { defineStore } from 'pinia'
import { toRefs } from 'vue'
import { net } from '@/lib/network'

export const useNetwork = defineStore('network', () => {
  function dismissFailed() { net.failed = 0; net.lastError = '' }
  return { ...toRefs(net), dismissFailed }
})
