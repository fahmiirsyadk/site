import { inertHtml as ih } from 'foldkit/html'

export const githubIcon = ih.svg(
  [
    ih.AriaHidden(true),
    ih.Xmlns('http://www.w3.org/2000/svg'),
    ih.Fill('none'),
    ih.ViewBox('0 0 24 24'),
    ih.Class('inline-block h-3 w-3 align-[-0.15em]'),
  ],
  [
    ih.path([
      ih.D(
        'M12 2.5a9.5 9.5 0 0 0-3 18.51c.475.09.65-.206.65-.457v-1.79c-2.65.576-3.2-1.12-3.2-1.12-.43-1.1-1.05-1.4-1.05-1.4-.86-.59.065-.58.065-.58.95.067 1.45.98 1.45.98.85 1.45 2.23 1.03 2.77.79.085-.615.33-1.03.6-1.27-2.12-.24-4.35-1.06-4.35-4.72 0-1.04.37-1.89.98-2.56-.1-.24-.42-1.21.09-2.52 0 0 .8-.26 2.62.98a9.1 9.1 0 0 1 4.77 0c1.82-1.24 2.62-.98 2.62-.98.51 1.31.19 2.28.09 2.52.61.67.98 1.52.98 2.56 0 3.67-2.23 4.47-4.36 4.71.34.3.64.87.64 1.76v2.6c0 .25.17.55.66.46A9.5 9.5 0 0 0 12 2.5Z',
      ),
      ih.Fill('currentColor'),
      ih.FillRule('evenodd'),
      ih.ClipRule('evenodd'),
    ]),
  ],
)

export const mailIcon = ih.svg(
  [
    ih.AriaHidden(true),
    ih.Xmlns('http://www.w3.org/2000/svg'),
    ih.Fill('none'),
    ih.ViewBox('0 0 24 24'),
    ih.Stroke('currentColor'),
    ih.StrokeWidth('1.75'),
    ih.Class('inline-block h-3 w-3 align-[-0.15em]'),
  ],
  [
    ih.path([
      ih.D(
        'm4 6.5 8 5.5 8-5.5M5 5h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
      ),
      ih.StrokeLinecap('round'),
      ih.StrokeLinejoin('round'),
    ]),
  ],
)

export const sunIcon = ih.svg(
  [
    ih.ViewBox('0 0 24 24'),
    ih.Class('theme-icon'),
    ih.AriaHidden(true),
    ih.Fill('none'),
    ih.Stroke('currentColor'),
    ih.StrokeWidth('1.75'),
    ih.StrokeLinecap('round'),
    ih.StrokeLinejoin('round'),
  ],
  [
    ih.circle([ih.Cx('12'), ih.Cy('12'), ih.R('4')]),
    ih.path([
      ih.D(
        'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41',
      ),
    ]),
  ],
)

export const moonIcon = ih.svg(
  [
    ih.ViewBox('0 0 24 24'),
    ih.Class('theme-icon'),
    ih.AriaHidden(true),
    ih.Fill('none'),
    ih.Stroke('currentColor'),
    ih.StrokeWidth('1.75'),
    ih.StrokeLinecap('round'),
    ih.StrokeLinejoin('round'),
  ],
  [ih.path([ih.D('M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z')])],
)
