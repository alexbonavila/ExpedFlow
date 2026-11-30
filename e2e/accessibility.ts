import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'

export async function checkAccessibility(page: Page): Promise<void> {
    const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    expect(result.violations).toEqual([])
}

export async function expectButtonContrast(button: Locator): Promise<void> {
    const contrast = await button.evaluate((element) => {
        const luminance = (value: string) => {
            const components = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value)
            if (!components)
                throw new Error('Expected an opaque RGB button color')
            const [red = 0, green = 0, blue = 0] = components
                .slice(1)
                .map((component) => {
                    const channel = Number(component) / 255
                    return channel <= 0.04045
                        ? channel / 12.92
                        : ((channel + 0.055) / 1.055) ** 2.4
                })
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue
        }
        const { color, backgroundColor } = window.getComputedStyle(element)
        const foreground = luminance(color)
        const background = luminance(backgroundColor)
        return (
            (Math.max(foreground, background) + 0.05) /
            (Math.min(foreground, background) + 0.05)
        )
    })
    expect(contrast).toBeGreaterThanOrEqual(4.5)
}
