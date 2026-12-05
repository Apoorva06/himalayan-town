"""House type -> building class (V03b.2). Each type lives in its own module and reuses parts.Building."""
from .cottage import Cottage
from .farmhouse import Farmhouse
from .granary import Granary
from .house import House
from .tower import Tower

TYPES = {'house': House, 'cottage': Cottage, 'farmhouse': Farmhouse, 'granary': Granary, 'tower': Tower}


def building(params, lod):
    return TYPES[params.type](params, lod)
