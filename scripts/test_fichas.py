"""Correr con: python -m unittest discover -s scripts -p "test_*.py" """
import unittest

import fichas


class Resumen(unittest.TestCase):
    RUBROS = ["Salud", "Aseo", "Sin clasificar", "Libros"]

    def test_suma_solo_el_anio_y_elige_el_rubro_mayor(self):
        filas = [[2024, 0, 0, 3, 0, 7, -2, 900, 9], [2025, 0, 0, 0, 0, 7, -2, 10, 1], [2025, 1, 0, 1, 0, 7, -2, 30, 2],
                 [2025, 0, 1, 0, 1, 7, -2, 25, 1], [2025, 0, 0, 2, 0, 7, -2, 5, 1], [2025, 0, 0, 3, 0, 7, -2, 1, 1]]
        self.assertEqual(fichas.resumir(7, "Uno", "Otros", filas, 2025, self.RUBROS), [7, "Uno", 2025, 71, 6, "Salud", "Otros"])
        sin_nombre = [[2025, 0, 0, 2, 0, 7, -2, 50, 1], [2025, 0, 0, 1, 0, 7, -2, 5, 1]]
        self.assertEqual(fichas.resumir(7, "Uno", "Otros", sin_nombre, 2025, self.RUBROS)[-2], "")

    def test_sin_compras_ese_anio(self):
        self.assertEqual(fichas.resumir(7, "Uno", "Otros", [[2019, 0, 0, 0, 0, 7, -2, 10, 1]], 2025, self.RUBROS), [7, "Uno", 2019, 0, 0, "", "Otros"])


if __name__ == "__main__":
    unittest.main()
