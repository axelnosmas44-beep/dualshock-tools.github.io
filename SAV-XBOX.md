# Tester une manette Xbox en magasin

1. Sur le PC, ouvrez la page dans Chrome ou Edge. Branchez une seule manette avec un câble USB de données. Cliquez sur **Tester une manette Xbox**, puis appuyez sur A.
2. Vérifiez la manette sélectionnée et choisissez son modèle. Windows peut donner le même nom à plusieurs modèles. Si plusieurs manettes sont visibles, sélectionnez celle du client et vérifiez que les touches correspondent au dessin.
3. Ouvrez **Test rapide** ou utilisez les contrôles de la page **Diagnostic**. Appuyez lentement sur les 16 commandes, y compris les clics des sticks. Surveillez les compteurs. Pressez les gâchettes à fond sans oublier de les relâcher. Vérifiez les butées réglables des modèles Elite avant de conclure à une course réduite.
4. Dans **Infos Joystick**, sélectionnez **Vérifier la circularité**. Faites deux tours lents en butée avec chaque stick. Faites revenir les sticks au centre. Posez la manette et cliquez sur **Mesurer la dérive au repos**. Ne touchez plus la manette pendant trois secondes. Gardez cette fenêtre active.
5. Si le test de vibrations est disponible, lancez-le et indiquez si vous avez ressenti les vibrations. Vous pouvez refaire les mesures sans effacer vos saisies avec **Refaire les tests**.
6. Ouvrez **Rapport SAV (PDF)**. Scannez le code produit, relevez le numéro de série et vérifiez les résultats. Pour un groupe en défaut, sélectionnez les touches concernées. Complétez la décision et téléchargez le PDF avant de quitter. **Nouvelle manette** efface le dossier et les mesures. Après une déconnexion, les résultats restent consultables sans être associés à la prochaine manette.

## Afficher les mesures

- **Normal** montre les positions des deux sticks. Les valeurs LX et LY correspondent au stick gauche, RX et RY au stick droit.
- **Zoom ×10** agrandit les mouvements près du centre. **Vérifier la circularité** colore les secteurs parcourus et affiche le même écart moyen que le PDF à partir de 90 % de couverture. Le changement de vue conserve les relevés.
- **Debug** donne la valeur actuelle de chaque commande, son maximum et le nombre d’appuis. **Rapport SAV (PDF)** reprend les mesures de la session en cours, y compris depuis le test rapide.

## Interpréter le rapport

Les données sont celles du navigateur. Les pilotes peuvent appliquer un filtrage ou une zone morte. Un résultat proposé reste modifiable. Ces repères servent au tri en magasin et ne constituent pas des tolérances Microsoft.

- Chaque groupe requiert un appui puis un relâchement sur toutes ses touches. Deux appuis espacés de moins de 100 ms demandent une vérification. La course attendue d’une gâchette va jusqu’à au moins 95 % avec retour à 5 % ou moins.
- Chaque tour est divisé en 72 secteurs de 5°. La mesure conserve le rayon maximal de chaque secteur atteint au-delà de la mi-course. L’écart circulaire est la moyenne des distances absolues à un rayon de 100 % sur les secteurs remplis. Il faut couvrir au moins 90 % des secteurs.
- La dérive est la distance au centre de la position moyenne au repos. Le pic est la distance maximale au repos. Refaire le contrôle si la dérive atteint 6 %, le pic 10 %, l’écart circulaire 20 % ou si le rayon d’un secteur couvert reste inférieur à 85 %.
- En cas d’alerte, un contrôle automatique reste « Non testé » jusqu’à validation par le vendeur. Les tirets dans les mesures indiquent des valeurs indisponibles. Un bouton non essayé et une commande défaillante peuvent produire le même relevé.
- Le mode Xbox utilise uniquement la disposition standard de la Gamepad API. Aucune écriture de calibration. Le bouton Xbox, le partage et les palettes ne sont pas évalués séparément. La batterie et le numéro de série ne sont pas lus. Contrôler séparément la prise casque et le connecteur USB. Le modèle sélectionné n’atteste pas de la compatibilité matérielle.

## Vérification technique

Exécuter `node --test tests/xbox.test.js` puis `npm run build:prod`. Avant utilisation en magasin, contrôler le fonctionnement avec une manette connue et vérifier le code-barres d'un PDF imprimé avec la douchette du comptoir. Les sources adaptées sous licence MIT sont détaillées dans [CREDITS.md](CREDITS.md).
