// The app's icons, from Lucide. Each is drawn once here at its usual size;
// CSS sets the colour (currentColor) and any per-place size.
import { createElement } from 'react';
import {
    Baby,
    CircleHelp,
    Cross,
    Download,
    Eye,
    Gem,
    House,
    LayoutGrid,
    Menu,
    Pencil,
    Plus,
    Search,
    SquareDashedMousePointer,
    Trash2,
    TreeDeciduous,
    Upload,
    User,
    X,
} from 'lucide-react';

const icon = (Component, size = 16) =>
    createElement(Component, { size, strokeWidth: 2, 'aria-hidden': true, focusable: false, className: 'icon' });

export const Icons = {
    tree: icon(TreeDeciduous, 28),
    search: icon(Search),
    plus: icon(Plus),
    edit: icon(Pencil),
    trash: icon(Trash2),
    download: icon(Download),
    upload: icon(Upload),
    close: icon(X, 18),
    birth: icon(Baby),
    death: icon(Cross),
    marriage: icon(Gem),
    person: icon(User),
    list: icon(Menu, 20),
    grid: icon(LayoutGrid),
    eye: icon(Eye),
    home: icon(House),
    help: icon(CircleHelp),
    multiSelect: icon(SquareDashedMousePointer),
};

export { icon };
