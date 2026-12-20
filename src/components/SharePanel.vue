<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { repo } from '@/lib'
import { inviteLink } from '@/lib/logic'
import { useAuth } from '@/stores/auth'
import type { List, Member } from '@/lib/types'

const props = defineProps<{ list: List }>()
const emit = defineEmits<{ codeChanged: [code: string]; close: [] }>()
const auth = useAuth(); const router = useRouter()
const members = ref<Member[]>([])
const msg = ref(''); const err = ref('')
const link = computed(() => inviteLink(location.href, props.list.invite_code))
const isOwner = computed(() => props.list.owner_id === auth.user?.id)

async function loadMembers() {
  try { members.value = await repo.fetchMembers(props.list.id) } catch (e) { err.value = (e as Error).message }
}
onMounted(loadMembers)

async function share() {
  try {
    if (navigator.share) await navigator.share({ title: props.list.name, url: link.value })
    else { await navigator.clipboard.writeText(link.value); msg.value = 'Lien copié !' }
  } catch { msg.value = link.value } // presse-papiers refusé : on affiche le lien
}
async function regenerate() {
  if (!confirm("Générer un nouveau lien ? L'ancien ne fonctionnera plus.")) return
  try { emit('codeChanged', await repo.regenerateCode(props.list.id)); msg.value = 'Nouveau lien généré' }
  catch (e) { err.value = (e as Error).message }
}
async function kick(m: Member) {
  const self = m.user_id === auth.user?.id
  if (!confirm(self ? 'Quitter cette liste ?' : `Retirer ${m.display_name ?? 'ce membre'} ?`)) return
  try {
    await repo.removeMember(props.list.id, m.user_id)
    if (self) await router.replace('/'); else await loadMembers()
  } catch (e) { err.value = (e as Error).message }
}
defineExpose({ loadMembers })
</script>

<template>
  <section class="share" data-testid="share-panel">
    <header class="share-head">
      <h2>Partage</h2>
      <button class="close" aria-label="Fermer le partage" title="Fermer" data-testid="close-share" @click="emit('close')">✕</button>
    </header>
    <div class="row">
      <input :value="link" readonly aria-label="Lien d'invitation" data-testid="invite-link" @focus="($event.target as HTMLInputElement).select()" />
      <button class="primary" data-testid="share" @click="share">Partager</button>
    </div>
    <p v-if="msg" class="muted" data-testid="share-msg">{{ msg }}</p>
    <p v-if="err" class="error" role="alert">{{ err }}</p>
    <button v-if="isOwner" data-testid="regenerate" @click="regenerate">Régénérer le lien</button>
    <ul class="members">
      <li v-for="m in members" :key="m.user_id" data-testid="member">
        <img v-if="m.avatar_url" :src="m.avatar_url" alt="" referrerpolicy="no-referrer" />
        <span class="grow">{{ m.display_name ?? 'Utilisateur' }}<em v-if="m.is_owner" class="muted"> (propriétaire)</em></span>
        <button v-if="m.user_id === auth.user?.id && !m.is_owner" data-testid="leave" @click="kick(m)">Quitter</button>
        <button v-else-if="isOwner && !m.is_owner" class="danger" data-testid="kick" @click="kick(m)">Retirer</button>
      </li>
    </ul>
  </section>
</template>
