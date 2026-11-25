import compositeFragment from './shaders/composite.frag?raw'
import footerFragment from './shaders/footer.frag?raw'
import footerVertex from './shaders/footer.vert?raw'

export const seaShaders = {
  vertex: footerVertex,
  sceneFragment: footerFragment,
  compositeFragment,
}
