import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { listProjects, loadCurrentProject } from './lib/storage';

const items = () => loadCurrentProject()?.walls[0]?.items ?? [];

describe('App', () => {
  it('saves a tapped part to local storage and restores it on the next visit', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const before = items().length;
    await user.click(screen.getByRole('button', { name: 'Cabinet' }));
    expect(items()).toHaveLength(before + 1);
    expect(screen.getByRole('heading', { name: 'Cabinet' })).toBeTruthy();

    unmount();
    render(<App />);
    expect(items()).toHaveLength(before + 1);
    expect(listProjects()).toHaveLength(1);
  });

  it('edits a size typed in feet and inches, then undoes it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Shelf' }));
    const width = screen.getByRole('textbox', { name: 'Width' });
    await user.clear(width);
    await user.type(width, `4' 2 1/2"{Enter}`);
    expect(items().at(-1)?.w).toBe(50.5);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(items().at(-1)?.w).toBe(36);
  });

  it('switches one field between inches and feet and remembers it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(screen.getByRole('button', { name: 'Shelf' }));
    const box = (name: string) =>
      screen.getByRole<HTMLInputElement>('textbox', { name }).value;
    expect(box('Width')).toBe('36"');
    await user.click(screen.getByRole('button', { name: 'Show width in feet' }));
    expect(box('Width')).toBe("3'");
    expect(box('From floor')).not.toContain("'");
    expect(items().at(-1)?.w).toBe(36);

    const width = screen.getByRole('textbox', { name: 'Width' });
    await user.clear(width);
    await user.type(width, '4{Enter}');
    expect(items().at(-1)?.w).toBe(48);
    await user.click(screen.getByRole('button', { name: 'Increase width' }));
    expect(items().at(-1)?.w).toBe(60);

    unmount();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Shelf' }));
    expect(box('Width')).toBe("3'");
  });

  it('adjusts a number by 1/16" with the buttons and by dragging, in one undo', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Shelf' }));
    await user.click(screen.getByRole('button', { name: 'Increase width' }));
    expect(items().at(-1)?.w).toBe(36.0625);

    const width = screen.getByRole('textbox', { name: 'Width' });
    fireEvent.pointerDown(width, { button: 0, clientX: 100 });
    for (const clientX of [94, 80, 70, 88]) fireEvent.pointerMove(width, { clientX });
    fireEvent.pointerUp(width);
    expect(items().at(-1)?.w).toBe(36.0625 - 4 / 16);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(items().at(-1)?.w).toBe(36.0625);
  });

  it('ignores a size it cannot read', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Shelf' }));
    const width = screen.getByRole('textbox', { name: 'Width' });
    await user.clear(width);
    await user.type(width, 'wide');
    expect(screen.getByText(/Try a length like/)).toBeTruthy();
    await user.tab();
    expect(items().at(-1)?.w).toBe(36);
  });

  it('creates a project with a wall of the requested size', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'My first wall' }));
    await user.click(screen.getByRole('button', { name: 'New project' }));
    const dialog = within(screen.getByRole('dialog'));
    const name = dialog.getByRole('textbox', { name: 'Project name' });
    await user.clear(name);
    await user.type(name, 'Garage');
    const width = dialog.getByRole('textbox', { name: 'Wall width' });
    await user.clear(width);
    await user.type(width, "20'{Enter}");
    await user.click(dialog.getByRole('button', { name: 'Create project' }));
    expect(loadCurrentProject()).toMatchObject({
      name: 'Garage',
      walls: [{ width: 240 }],
    });
    expect(listProjects()).toHaveLength(2);
  });
});
