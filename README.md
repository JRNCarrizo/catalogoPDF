# Vinoteca

Programa para llevar el stock de vinos y armar un PDF con precios. Cada persona lo instala en su PC, pone su nombre y sus colores, y el catálogo sale con esa marca. El stock queda en esa computadora.

## Compartirlo

1. Instalá [Node.js](https://nodejs.org/) en esta PC.
2. En esta carpeta:

```
npm install
npm run dist
```

3. Pasales el archivo `release\Vinoteca-Setup-1.0.0.exe`.
4. Lo instalan y, en Ajustes, cargan el nombre, los colores y el contacto. Eso se ve en el programa y en el PDF.

Windows puede avisar que el instalador no tiene una firma de pago. En ese cartel: Más información, y después Ejecutar de todas formas.

## Actualizarlo a distancia

El programa mira el último release de [JRNCarrizo/catalogoPDF](https://github.com/JRNCarrizo/catalogoPDF/releases). El repositorio tiene que seguir público, porque si no las otras PCs no pueden bajar el instalador.

Para publicar un cambio:

1. Subí `"version"` en `package.json` (1.0.0 pasa a 1.0.1).
2. `npm run dist`
3. En GitHub, creá un release con el tag `v1.0.1`.
4. Adjuntá `release\Vinoteca-Setup-1.0.1.exe` y publicá el release.

Las PCs que ya tienen el programa lo ven al abrirlo, lo descargan y lo instalan. El stock y la marca no se borran.
