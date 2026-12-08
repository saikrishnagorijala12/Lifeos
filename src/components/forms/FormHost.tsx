import { useStore } from '../../store.tsx'
import { Modal } from '../ui.tsx'
import { ActivityForm } from './ActivityForm.tsx'
import { FoodForm } from './FoodForm.tsx'
import { GoalForm } from './GoalForm.tsx'
import { CategoryForm, MetricEntryForm, MetricForm, WaterForm, WeightForm, WeightTargetsForm } from './SimpleForms.tsx'

/** The one dialog every "add / edit" button opens. */
export function FormHost() {
  const { form, open } = useStore()
  if (!form) return null
  const done = () => open(null)
  const verb = 'id' in form.init && form.init.id ? 'Edit' : 'Add'
  const { title, body } = (() => {
    switch (form.kind) {
      case 'activity': return { title: `${verb} activity`, body: <ActivityForm init={form.init} done={done} /> }
      case 'food': return { title: `${verb === 'Add' ? 'Log' : 'Edit'} ${form.init.drink != null ? 'drink' : 'food'}`, body: <FoodForm init={form.init} done={done} /> }
      case 'foodItem': return { title: `${verb} saved ${form.init.drink != null ? 'drink' : 'food'}`, body: <FoodForm init={form.init} done={done} item /> }
      case 'water': return { title: `${verb} water`, body: <WaterForm init={form.init} done={done} /> }
      case 'weight': return { title: `${verb === 'Add' ? 'Record' : 'Edit'} weight`, body: <WeightForm init={form.init} done={done} /> }
      case 'weightTargets': return { title: 'Weight targets', body: <WeightTargetsForm done={done} /> }
      case 'metric': return { title: `${verb} custom tracker`, body: <MetricForm init={form.init} done={done} /> }
      case 'metricEntry': return { title: `${verb === 'Add' ? 'Log' : 'Edit'} custom entry`, body: <MetricEntryForm init={form.init} done={done} /> }
      case 'goal': return { title: `${verb} goal`, body: <GoalForm init={form.init} done={done} /> }
      case 'category': return { title: `${verb} category`, body: <CategoryForm init={form.init} done={done} /> }
    }
  })()
  return <Modal key={JSON.stringify(form)} title={title} onClose={done}>{body}</Modal>
}
