import ditheredImageFragment from '../../../shaders/dithered-image.frag?raw'
import ditheredImageVertex from '../../../shaders/dithered-image.vert?raw'

export const ditheredImageShaders = {
  vertex: ditheredImageVertex,
  fragment: ditheredImageFragment,
}
