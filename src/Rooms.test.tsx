import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { loadCurrentProject } from './lib/storage';

const room = () => loadCurrentProject()?.rooms[0];

async function openRoom() {
  const user = userEvent.setup();
  const app = render(<App />);
  await user.click(screen.getByRole('button', { name: 'Add room' }));
  const dialog = within(screen.getByRole('dialog'));
  await user.click(dialog.getByRole('button', { name: 'Add room' }));
  const type = async (name: string, text: string) => {
    const box = screen.getByRole('textbox', { name });
    await user.clear(box);
    await user.type(box, `${text}{Enter}`);
  };
  const click = (name: string) => user.click(screen.getByRole('button', { name }));
  return { user, app, type, click };
}

describe('rooms', () => {
  it('stands a labelled green circle in for a Christmas tree, and keeps it', async () => {
    const { app, type, click } = await openRoom();
    await click('Circle');
    await type('Diameter', '50');
    await type('Label', 'Christmas tree');
    await click('Green');
    const tree = { kind: 'circle', w: 50, d: 50, label: 'Christmas tree' };
    expect(room()?.items).toMatchObject([{ ...tree, color: '#a9d3a4' }]);

    app.unmount();
    render(<App />);
    expect(screen.getByText('Christmas tree')).toBeTruthy();
  });

  it('resizes the room, and undoes it', async () => {
    const { type, click } = await openRoom();
    await type('Width', "20'");
    await type('Length', '15\' 6"');
    expect(room()).toMatchObject({ width: 240, length: 186 });
    await click('Undo');
    expect(room()).toMatchObject({ width: 240, length: 144 });
  });

  it('turns, nudges and deletes with the keyboard', async () => {
    const { user, click } = await openRoom();
    await click('Couch');
    await user.keyboard('r');
    const turned = room()?.items[0];
    expect(turned?.angle).toBe(90);
    await user.keyboard('{ArrowDown}');
    expect(room()?.items[0]?.y).toBe((turned?.y ?? 0) + 1);
    await user.keyboard('{Delete}');
    expect(room()?.items).toEqual([]);
  });

  it('leaves the walls alone', async () => {
    const { user, click } = await openRoom();
    const walls = loadCurrentProject()?.walls;
    await click('Desk');
    await user.keyboard('{Control>}a{/Control}{Delete}');
    expect(loadCurrentProject()?.walls).toEqual(walls);
    await click('Delete room');
    expect(loadCurrentProject()?.rooms).toEqual([]);
    expect(screen.getByRole('button', { name: 'Cut list' })).toBeTruthy();
  });
});
